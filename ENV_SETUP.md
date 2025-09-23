# Cursor作成
# 環境変数の設定

## 必要な環境変数

このプロジェクトでは以下の環境変数が必要です：

### 必須の環境変数

```bash
# Garmin Connect API認証情報
GARMIN_EMAIL=your_email@example.com
GARMIN_PASSWORD=your_password
```

### オプションの環境変数

```bash
# API設定（デフォルト値）
GARMIN_API_TIMEOUT=30000
GARMIN_MAX_RETRIES=3
```

## 設定方法

### 1. .envファイルを作成

プロジェクトのルートディレクトリに`.env`ファイルを作成し、以下の内容を記述してください：

```bash
# .envファイル
GARMIN_EMAIL=your_actual_email@example.com
GARMIN_PASSWORD=your_actual_password
```

### 2. dotenvパッケージのインストール

```bash
npm install dotenv
```

### 3. index.jsの更新

`index.js`の先頭に以下を追加してください：

```javascript
require('dotenv').config();
```

### 4. .gitignoreの更新

`.env`ファイルがGitにコミットされないように、`.gitignore`に以下を追加してください：

```
.env
```

## セキュリティ注意事項

- `.env`ファイルは絶対にGitにコミットしないでください
- 本番環境では環境変数を直接設定することを推奨します
- パスワードは強力なものを使用してください 
