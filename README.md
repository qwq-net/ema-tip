# えまちっぷ

Winning Post などのプレイデータをもとに、仲間内で仮想の競馬と馬券を楽しむための Web アプリです。実際のお金は使用しません。

![出馬表で1着から3着の馬を選んで馬券を購入し、結果発表で的中して払戻が付く様子](assets/demo.gif)

## 起動方法

Docker と [Task](https://taskfile.dev/) が必要です。

1. `.env.sample` をコピーして `.env` を作成し、必要な値を設定します。
2. `task up` でコンテナを起動します。
3. 初回のみ `task db:setup` でデータベースを準備します。

起動後は `http://localhost:3000` で利用できます。コマンドの一覧は `task --list` で確認できます。

本番環境、外部公開、マスタデータ、管理者の設定は [運用](docs/operations.md) を参照してください。

## 開発者向け

Next.js の App Router で実装しています。データベースは PostgreSQL と Drizzle ORM、セッションとキャッシュは Redis、認証は Auth.js を使用しています。

ソースコードは Feature-Sliced Design に基づいて分割しています。

| 場所           | 内容                                          |
| -------------- | --------------------------------------------- |
| `src/app`      | ページと API ルート                           |
| `src/widgets`  | 複数の機能を組み合わせた画面の部品            |
| `src/features` | 馬券の購入、ランキング、管理画面などの機能    |
| `src/entities` | 払戻の計算など、対象ごとのデータと処理        |
| `src/shared`   | 共通の UI、ユーティリティ、データベース、設定 |

変更後は `task check` で Lint、型、フォーマットを検査し、`task test` でテストを実行します。
