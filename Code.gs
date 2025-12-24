/**
 * Notion New Page Notification Script
 * Version: 1.0.0
 * 
 * このスクリプトは、Notionのデータベースに新しいページが追加されたことを検知し、
 * Gmailに通知を送るためのものです。
 * 
 * 詳しい設定方法は、同梱の README.md または GitHubリポジトリを参照してください。
 */

// ==========================================
// 1. 設定エリア (CONFIGURATION)
// ==========================================

// 【必須】 Notionの「内部インテグレーション」から取得したシークレットキー
// 例: "secret_abc123..."
const NOTION_API_KEY = PropertiesService.getScriptProperties().getProperty('NOTION_API_KEY') || 'ここにAPIキーを貼り付けてください';

// 【必須】 通知を受け取りたいNotionデータベースのID
// データベースのURLに含まれる32桁の英数字です
const DATABASE_ID = PropertiesService.getScriptProperties().getProperty('DATABASE_ID') || 'ここにデータベースIDを貼り付けてください';

// 【任意】 通知先のメールアドレス
// 指定しない場合(空欄の場合)は、このスクリプトを実行しているGoogleアカウントのメールアドレスに届きます
const TARGET_EMAIL = PropertiesService.getScriptProperties().getProperty('TARGET_EMAIL') || ''; 


// ==========================================
// 2. メイン処理 (この関数をトリガー設定します)
// ==========================================
function checkNotionUpdates() {
  // 設定チェック
  if (NOTION_API_KEY.includes('APIキーを貼り付け')) {
    console.error('エラー: NOTION_API_KEY が設定されていません。コードの「設定エリア」を確認してください。');
    return;
  }

  // 通知先アドレスの確定
  const recipient = TARGET_EMAIL || Session.getActiveUser().getEmail();

  // 前回チェックした時刻を取得
  const props = PropertiesService.getScriptProperties();
  const lastChecked = props.getProperty('LAST_CHECKED_TIME');
  const now = new Date().toISOString();
  
  // フィルタ設定
  let filter;
  
  if (lastChecked) {
    // 前回実行時より後に作成されたページを探す
    filter = {
      "timestamp": "created_time",
      "created_time": {
        "after": lastChecked
      }
    };
  } else {
    // 初回実行時
    console.log("初回実行を検知しました。現在の時刻を基準点として保存します。");
    // 通知は送らず、時刻だけ保存して終了
    props.setProperty('LAST_CHECKED_TIME', now);
    
    // 設定完了のテストメールだけ送る
    GmailApp.sendEmail(
      recipient, 
      "【Notion通知】設定が完了しました", 
      "スクリプトの初期設定が成功しました。\n以後、新しいページが追加されるとこのアドレスに通知が届きます。"
    );
    return;
  }

  try {
    const response = fetchNotionPages(filter);
    const pages = response.results;

    if (pages && pages.length > 0) {
      console.log(`${pages.length} 件の新しいページが見つかりました。`);
      
      pages.forEach(page => {
        const title = getPageTitle(page);
        const url = page.url;
        const createdTime = new Date(page.created_time).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
        
        const subject = `[Notion] 新着: ${title}`;
        const body = `
Notionデータベースに新しいページが追加されました。

■ タイトル
${title}

■ 作成日時
${createdTime}

■ リンク
${url}

-------------------------------------
※このメールはGoogle Apps Scriptから自動送信されています。
`;
        // メール送信
        GmailApp.sendEmail(recipient, subject, body);
      });
      
    } else {
      console.log("新しいページはありませんでした。");
    }

    // チェック完了時刻を更新
    props.setProperty('LAST_CHECKED_TIME', now);

  } catch (e) {
    console.error("実行エラーが発生しました: " + e.toString());
    // エラー時は自分に通知して気づけるようにする
    GmailApp.sendEmail(recipient, "[エラー] Notion通知スクリプト", "スクリプトの実行中にエラーが発生しました:\n\n" + e.toString());
  }
}

// ==========================================
// 3. 内部用・補助関数 (ここから下は変更不要)
// ==========================================

function fetchNotionPages(filter) {
  const url = `https://api.notion.com/v1/databases/${DATABASE_ID}/query`;
  
  // 一度に取得する件数（大量通知防止のため10件に制限）
  const payload = {
    "page_size": 10
  };
  
  if (filter) {
    payload["filter"] = filter;
  }

  const options = {
    "method": "post",
    "headers": {
      "Authorization": `Bearer ${NOTION_API_KEY}`,
      "Notion-Version": "2022-06-28",
      "Content-Type": "application/json"
    },
    "payload": JSON.stringify(payload),
    "muteHttpExceptions": true
  };

  const response = UrlFetchApp.fetch(url, options);
  const json = JSON.parse(response.getContentText());

  if (response.getResponseCode() !== 200) {
    throw new Error(`Notion APIエラー (${json.code}): ${json.message}`);
  }

  return json;
}

// ページのタイトルプロパティを安全に取得する関数
function getPageTitle(page) {
  const props = page.properties;
  let title = "タイトルなし";

  // プロパティの中から "title" タイプを探す
  for (const key in props) {
    if (props[key].type === "title") {
      const titleArray = props[key].title;
      if (titleArray && titleArray.length > 0) {
        title = titleArray.map(t => t.plain_text).join("");
      }
      break;
    }
  }
  return title;
}
