# 運用

本番環境の起動と更新、外部公開、マスタデータと権限の管理について説明します。

## 本番環境

Proxmox VM 上の Docker で運用し、Cloudflare Tunnel 経由で公開します。VM は Ubuntu、vCPU 2以上、メモリ4GB以上を推奨します。構成の根拠となる計測結果は [パフォーマンス特性と検証記録](performance.md) にあります。

`.env` に `TUNNEL_TOKEN` を設定し、VM 上で次のコマンドを実行します。

| コマンド            | 内容                                                         |
| ------------------- | ------------------------------------------------------------ |
| `task prod:up`      | 最新のソースコードを取得し、起動または更新                   |
| `task prod:migrate` | データベースのスキーマを更新。スキーマを変更した場合だけ実行 |
| `task prod:down`    | 停止                                                         |

## 開発環境の外部公開

スマートフォンなどの実機で確認する場合は、開発環境も Cloudflare Tunnel で公開できます。Cloudflare Zero Trust でトンネルを作成し、`.env` に `TUNNEL_TOKEN` を設定すると、`task up` で `tunnel` コンテナも起動します。接続の状況は `task logs:tunnel` で確認します。

## マスタデータ

マスタデータは次の JSON で管理しています。変更後は `task db:seed` で反映します。

| ファイル                          | 内容       |
| --------------------------------- | ---------- |
| `src/shared/db/seeds/venues.json` | 競馬場     |
| `src/shared/db/seeds/races.json`  | レース定義 |
| `src/shared/db/seeds/horses.json` | 馬         |

## 管理者と権限

Discord の固有 ID を管理画面の「Discord管理者ID」に登録すると、その ID で初めてログインした利用者が管理者になります。ID の初期値は `src/shared/db/seed.ts` にあり、マスタデータだけを投入する場合にも登録されます。

登録済みの利用者の権限はこの設定では変わりません。管理画面の「ユーザー管理」から変更するか、`task db:role` を実行して利用者と権限を選択します。

## SSE の接続維持

レースの状況は SSE で配信しています。Cloudflare を経由する通信は、100秒間データが流れないと HTTP 524 で切断されるため、次の2つの処理で接続を維持します。

- サーバーは約30秒ごとに ping を送信する。間隔は `src/app/api/events/race-status/route.ts` で設定する。
- クライアントは40秒以上 ping が届かない場合に再接続する。時間は `src/shared/hooks/use-sse.ts` で設定する。

タイムアウトが発生する場合は、この2つの値を調整します。
