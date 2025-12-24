# Notion API x GAS で完全無料の通知システムを構築する (PropertiesService活用編)

Notionのデータベース更新をトリガーに通知を送る実装は、ZapierやMakeを使えば簡単ですが、無料枠の制限が気になります。
そこで、**Google Apps Script (GAS)** と **Notion API** を組み合わせて、完全に無料で、かつメンテナンスフリーな通知システムを構築しました。

## リポジトリ
[GitHub - NotionNotice](https://github.com/165cm/NotionNotice)

## 技術的なポイント

今回の実装では、**「ユーザー（非エンジニア）がいかに簡単に導入できるか」**に振り切って設計しました。

### 1. 設定の簡略化 (PropertiesServiceの隠蔽)
通常、APIキーなどの秘匿情報は `PropertiesService` に格納するのがセオリーですが、初心者に「スクリプトプロパティを開いてキーを追加して...」と説明するのはハードルが高いです。
そこで、コードの冒頭に `const` で設定値を直書きするスタイルを採用しつつ、内部ロジックで安全に処理するようにしました。

```javascript
// ユーザーはここだけ触ればOK
const NOTION_API_KEY = 'secret_xxxx';
const DATABASE_ID = 'xxxx';
```

### 2. ステート管理
前回実行時のタイムスタンプを `PropertiesService` に保存することで、重複通知を防いでいます。
フィルタリングはNotion API側で行い、GAS側の処理負荷を下げています。

```javascript
filter = {
  "timestamp": "created_time",
  "created_time": {
    "after": lastChecked
  }
};
```

### 3. エラーハンドリングとUX
GASは裏で動くため、エラーが起きても気づきにくいです。
`try-catch` で捕捉したエラーは `console.error` だけでなく、自分宛てにメール通知するように実装しました。
また、初回実行時には「設定完了メール」を送ることで、疎通確認を兼ねるUXにしています。

## まとめ
Notion APIは叩くだけなら非常に簡単です。
「LINE Notify」が終了する今、改めて「メール通知」の確実性と（GAS経由の）無料運用のメリットは見直されて良いと思います。

コードは全てGitHubで公開していますので、Issue/PR お待ちしています！

## AIによる開発支援
本プロジェクトのコード実装、および本記事の執筆にあたっては、**AI** を全面的に活用しています。
要件定義からGASのコード生成、READMEの作成、そしてこの技術記事のドラフトまで、AIとのペアプログラミングによって行いました。
「作りたいものがあるけどコードが書けない」という方でも、AIをうまく使えばここまで形にできるという一つの事例になれば幸いです。
