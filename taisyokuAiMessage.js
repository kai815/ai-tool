require('dotenv').config();
const { google } = require('googleapis');
const axios = require('axios');

class TaisyokuMessageGenerator {
  constructor() {
    this.sheets = google.sheets({ version: 'v4', auth: this.getGoogleAuth() });
    this.spreadsheetId = process.env.GOOGLE_SPREADSHEET_TAISYOKU_ID;
    this.sheetName = process.env.GOOGLE_SHEET_NAME || 'Sheet1'; // デフォルトはSheet1
    this.openaiApiKey = process.env.OPENAI_API_KEY;
    this.anthropicApiKey = process.env.ANTHROPIC_API_KEY;
    this.messageTemplate = `
お疲れ様です。突然のDM失礼します。
コーポレート連絡会議に公開されている通りですが、次の挑戦のため、10月末で退職することになりました🙏
最終出社は9月30日(火)です。

{呼び方}さん
{思い出}

{最終文言}

残りわずかですが、少しでも何か残すので、引き続きよろしくお願いします！`

  }

  getGoogleAuth() {
    const auth = new google.auth.GoogleAuth({
      keyFile: process.env.GOOGLE_SERVICE_ACCOUNT_TAISYOKU_KEY_FILE,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    return auth;
  }

  // スプレッドシートからデータを読み取る
  async getSpreadsheetData() {
    try {
      const response = await this.sheets.spreadsheets.values.get({
        spreadsheetId: this.spreadsheetId,
        range: `${this.sheetName}!A3:L150`, // 3行目から150行目まで（OK列まで含む）
      });

      const rows = response.data.values || [];
      const processedData = [];
      console.error('rows.length', rows.length);

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        // 宛先が空の場合はスキップ
        if (!row[1] || row[1].trim() === '') {
          break;
        }

        processedData.push({
          no: row[0] || '',
          addressee: row[1] || '', // 宛先
          callName: row[2] || '', // 呼び方
          politenessLevel: row[3] || '', // 敬語レベル
          relationship: row[4] || '', // 関係性
          tone: row[5] || '', // トーン
          memory: row[6] || '', // 思い出
          finalMessage: row[7] || '', // 最終文言
          gptMessage: row[8] || '', // メッセージ(ChatGPT)
          claudeMessage: row[9] || '', // メッセージ(Claude)
          finalMessage: row[10] || '', // 最終
          ok: row[11] || '', // OK列
          rowIndex: i + 3 // 実際のスプレッドシートの行番号
        });
      }

      return processedData;
    } catch (error) {
      console.error('Error reading spreadsheet data:', error.message);
      throw error;
    }
  }

  // プロンプトテンプレートを取得
  getPromptTemplate(relationship) {
    const base = `
  あなたは退職メッセージを作成するプロ編集者です。出力は**プレーンテキストのみ**で、箇条書き・記号・Markdownなし。
  
  制約:
  - 冒頭に「DMで失礼します」等、自然な一言を含める
  - 「最終出社は2025年9月30日（火）」と「10月末で退職」の情報を**それぞれ一度だけ**自然に含める
  - 敬称は必ず「{呼び方}さん」で統一
  - 文量は5〜8文、絵文字はテンプレ内にある場合のみ使う
  - {最終文言}が空なら自然な締めを1文入れる
  
  入力:
  - 敬語レベル: {敬語レベル}
  - 関係性: {関係性}
  - トーン: {トーン}
  - 思い出: {思い出}
  - 最終文言: {最終文言}
  - 呼び方: {呼び方}
  
  テンプレート本文:
  ${this.messageTemplate}
  
  指示:
  - テンプレートの {呼び方} / {思い出} を入力に合わせて正しく差し替え
  - {思い出} が空の場合は、一般化した感謝（例: 日頃のレビュー支援 など）を1文で補う
  - {最終文言} が空のときは、関係性に応じた自然な締めを入れる
  `;

    const tail =
      relationship === '上司' || relationship === '役員'
        ? '文体は丁寧。「〜いたします」「〜申し上げます」を優先し、今後もご相談の可能性へ配慮を添える。'
        : relationship === '部下'
          ? '温かく、成長の後押しと今後の活躍への期待を明確に。'
          : relationship === '同期'
            ? '親しみのあるトーンで、関係継続の一言（ごはん・連絡など）を自然に含める。'
            : '礼儀正しく簡潔に、協働への感謝と前向きな余韻を残す。';

    return `${base}\n${tail}`.trim();
  }


  // プロンプトにデータを埋め込む
  buildPrompt(data) {
    const template = this.getPromptTemplate(data.relationship);

    return template
      .replace('{敬語レベル}', data.politenessLevel)
      .replace('{関係性}', data.relationship)
      .replace('{トーン}', data.tone)
      .replace('{思い出}', data.memory)
      .replace('{最終文言}', data.finalMessage)
      .replace('{呼び方}', data.callName);
  }

  // GPT APIを呼び出してメッセージを生成
  async generateMessageWithGPT(prompt) {
    try {
      const response = await axios.post('https://api.openai.com/v1/chat/completions', {
        model: 'gpt-4',
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ],
        max_tokens: 500,
        temperature: 0.7
      }, {
        headers: {
          'Authorization': `Bearer ${this.openaiApiKey}`,
          'Content-Type': 'application/json'
        }
      });

      return response.data.choices[0].message.content.trim();
    } catch (error) {
      console.error('Error calling GPT API:', error.message);
      throw error;
    }
  }

  // Claude APIを呼び出してメッセージを生成
  async generateMessageWithClaude(prompt) {
    try {
      const response = await axios.post('https://api.anthropic.com/v1/messages', {
        model: 'claude-sonnet-4-20250514',
        max_tokens: 500,
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ]
      }, {
        headers: {
          'x-api-key': this.anthropicApiKey,
          'Content-Type': 'application/json',
          'anthropic-version': '2023-06-01'
        }
      });

      return response.data.content[0].text.trim();
    } catch (error) {
      console.error('Error calling Claude API:', error.message);
      // 404や400の中身を見たいので詳細ログ
      if (error.response) {
        console.error('Claude API error:', error.response.status, error.response.data);
      } else {
        console.error('Claude API error:', error.message);
      }
      throw error;
    }
  }

  // スプレッドシートにメッセージを書き戻す
  async updateSpreadsheet(rowIndex, gptMessage, claudeMessage) {
    try {
      // GPT列（I列）にメッセージを追加
      await this.sheets.spreadsheets.values.update({
        spreadsheetId: this.spreadsheetId,
        range: `${this.sheetName}!I${rowIndex}`,
        valueInputOption: 'RAW',
        resource: {
          values: [[gptMessage]]
        }
      });

      // Claude列（J列）にメッセージを追加
      await this.sheets.spreadsheets.values.update({
        spreadsheetId: this.spreadsheetId,
        range: `${this.sheetName}!J${rowIndex}`,
        valueInputOption: 'RAW',
        resource: {
          values: [[claudeMessage]]
        }
      });

      console.log(`Updated row ${rowIndex} with generated messages`);
    } catch (error) {
      console.error(`Error updating spreadsheet row ${rowIndex}:`, error.message);
      throw error;
    }
  }

  // メイン処理
  async processAllMessages() {
    try {
      console.log('Starting message generation process...');

      const data = await this.getSpreadsheetData();
      console.log(`Found ${data.length} people to process`);

      let processedCount = 0;
      let skippedCount = 0;

      for (let i = 0; i < data.length; i++) {
        const person = data[i];
        console.log(`Processing ${i + 1}/${data.length}: ${person.addressee}`);

        // OK列がチェックされている場合はスキップ
        if (person.ok && person.ok.toString() === 'OK') {
          console.log(`⏭️ Skipped: ${person.addressee} (OK列がチェック済み) ${person.ok}`);
          skippedCount++;
          continue;
        }

        // 宛先が空の場合はスキップ
        if (!person.addressee || person.addressee.trim() === '') {
          console.log(`⏭️ Skipped: ${person.addressee} (宛先が空)`);
          skippedCount++;
          continue;
        }

        try {
          const prompt = this.buildPrompt(person);

          // GPTとClaudeで並列処理
          const [gptMessage, claudeMessage] = await Promise.all([
            this.generateMessageWithGPT(prompt),
            this.generateMessageWithClaude(prompt)
          ]);

          // スプレッドシートに書き戻し
          await this.updateSpreadsheet(person.rowIndex, gptMessage, claudeMessage);

          console.log(`✓ Completed: ${person.addressee}`);
          processedCount++;

          // API制限を考慮して少し待機
          await new Promise(resolve => setTimeout(resolve, 1000));

        } catch (error) {
          console.error(`Error processing ${person.addressee}:`, error.message);
          // エラーが発生しても次の人を処理
          continue;
        }
      }

      console.log('Message generation process completed!');
      console.log(`Processed: ${processedCount}, Skipped: ${skippedCount}`);
      return { success: true, processed: processedCount, skipped: skippedCount };

    } catch (error) {
      console.error('Error in main process:', error.message);
      return { success: false, error: error.message };
    }
  }
}

async function main() {
  // 必要な環境変数をチェック
  const requiredEnvVars = [
    'GOOGLE_SERVICE_ACCOUNT_TAISYOKU_KEY_FILE',
    'GOOGLE_SPREADSHEET_TAISYOKU_ID',
    'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY'
  ];

  const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

  if (missingVars.length > 0) {
    console.error('Missing required environment variables:', missingVars.join(', '));
    console.error('Please check your .env file');
    return;
  }

  const generator = new TaisyokuMessageGenerator();
  const result = await generator.processAllMessages();

  console.log(JSON.stringify(result, null, 2));
}

if (require.main === module) {
  main();
}

module.exports = { TaisyokuMessageGenerator };
