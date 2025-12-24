/**
 * Notion New Page Notification Script
 * Version: 1.1.0
 * 
 * Notionのデータベースに新しいページが追加されたら、Gmailに通知を送ります。
 * 以下の「設定エリア」の3箇所だけ書き換えればすぐに動きます。
 */

// ==========================================
// 1. 設定エリア (ここだけ書き換えてください！)
// ==========================================

// 【必須】 NotionのAPIキー (シークレット)
// インテグレーション作成時に取得した "secret_" から始まる文字列
const NOTION_API_KEY = '';

// 【必須】 データベースID
// データベースのURLに含まれる32桁の英数字
const DATABASE_ID = '';

// 【任意】 通知先のメールアドレス
// 空欄 '' のままだと、このスクリプトを実行している人のGmailに届きます
const TARGET_EMAIL = '';


// 👇 ここから下は変更しなくてOKです (難しいプログラムが書いてあります) 👇
// ==========================================

/**
 * メイン処理: この関数をトリガー設定してください
 */
function checkNotionUpdates() {
  // 1. 設定値のチェック
  const config = getConfig();
  if (!config) return; // エラーメッセージはgetConfig内で表示済み

  // 2. 前回チェック時刻の取得 (PropertiesServiceは裏で使用します)
  const scriptProperties = PropertiesService.getScriptProperties();
  const lastChecked = scriptProperties.getProperty('LAST_CHECKED_TIME');
  const now = new Date().toISOString();
  
  // 3. 検索条件(フィルタ)の作成
  let filter;
  if (lastChecked) {
    // 前回以降に作成されたページのみ取得
    filter = {
      "timestamp": "created_time",
      "created_time": {
        "after": lastChecked
      }
    };
  } else {
    // 初回実行時: 通知は飛ばさず、現在の時刻だけ記録して終了
    console.log("⚡ 初回実行: 基準時刻を保存しました。通知は次回以降から送信されます。");
    scriptProperties.setProperty('LAST_CHECKED_TIME', now);
    
    // 設定成功の確認メールを送る
    GmailApp.sendEmail(
      config.recipient, 
      "【Notion通知】設定完了のお知らせ", 
      "スクリプトの初期設定が成功しました！\n以後、Notionに新しいページが追加されるとこのアドレスに通知が届きます。\n\n現在の設定:\n・DB ID: " + config.dbId
    );
    return;
  }

  // 4. Notion APIへのアクセス
  try {
    const response = fetchNotionPages(config.apiKey, config.dbId, filter);
    const pages = response.results;

    if (pages && pages.length > 0) {
      console.log(`🔔 ${pages.length} 件の新しいページが見つかりました。`);
      
      pages.forEach(page => {
        sendNotification(config.recipient, page);
      });
      
    } else {
      console.log("💤 新しいページはありませんでした。");
    }

    // 5. 最終チェック時刻を更新
    scriptProperties.setProperty('LAST_CHECKED_TIME', now);

  } catch (e) {
    console.error("❌ エラー発生: " + e.toString());
    GmailApp.sendEmail(config.recipient, "[エラー] Notion通知bot", "スクリプト実行中にエラーが発生しました:\n" + e.toString());
  }
}

// -------------------------------------------------------------
// 以下、裏方の便利関数たち
// -------------------------------------------------------------

/**
 * 設定値を読み込み、不足があればエラーを出力する
 */
const getConfig = () => {
  // ユーザーが設定エリアに書いた値を優先し、
  // もし空ならScriptProperties(上級者向け設定)を見に行くハイブリッド仕様
  const apiKey = NOTION_API_KEY || PropertiesService.getScriptProperties().getProperty('NOTION_API_KEY');
  const dbId = DATABASE_ID || PropertiesService.getScriptProperties().getProperty('DATABASE_ID');
  const email = TARGET_EMAIL || PropertiesService.getScriptProperties().getProperty('TARGET_EMAIL') || Session.getActiveUser().getEmail();

  if (!apiKey || apiKey === '') {
    console.error('⛔ エラー: [NOTION_API_KEY] が空欄です。コード一番上の設定エリアに入力してください。');
    return null;
  }
  if (!dbId || dbId === '') {
    console.error('⛔ エラー: [DATABASE_ID] が空欄です。コード一番上の設定エリアに入力してください。');
    return null;
  }

  return { apiKey, dbId, recipient: email };
};

/**
 * 1件分の通知メールを送る
 */
function sendNotification(recipient, page) {
  const title = getPageTitle(page);
  const createdTime = new Date(page.created_time).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
  const url = page.url;
  
  const subject = `[Notion] 新着: ${title}`;
  const body = `
Notionに新しいページが追加されました！

📄 タイトル
${title}

📅 作成日時
${createdTime}

🔗 リンク
${url}

-------------------------------------
`;
  GmailApp.sendEmail(recipient, subject, body);
}

/**
 * Notion APIを叩いてページ一覧を取得する
 */
function fetchNotionPages(apiKey, dbId, filter) {
  const url = `https://api.notion.com/v1/databases/${dbId}/query`;
  const payload = { "page_size": 10 }; // 1回の最大通知数
  if (filter) payload["filter"] = filter;

  const options = {
    "method": "post",
    "headers": {
      "Authorization": `Bearer ${apiKey}`,
      "Notion-Version": "2022-06-28",
      "Content-Type": "application/json"
    },
    "payload": JSON.stringify(payload),
    "muteHttpExceptions": true
  };

  const response = UrlFetchApp.fetch(url, options);
  const json = JSON.parse(response.getContentText());

  if (response.getResponseCode() !== 200) {
    throw new Error(`Notion API Error (${json.code}): ${json.message}`);
  }
  return json;
}

/**
 * ページのプロパティからタイトルを抽出する
 */
function getPageTitle(page) {
  const props = page.properties;
  // プロパティの中から "title" タイプを探す
  for (const key in props) {
    if (props[key].type === "title") {
      const titleObj = props[key].title;
      if (titleObj && titleObj.length > 0) {
        return titleObj.map(t => t.plain_text).join("");
      }
    }
  }
  return "無題";
}
