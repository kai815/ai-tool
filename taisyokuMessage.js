const fs = require('fs');
const path = require('path');
const { google } = require('googleapis');
const OpenAI = require('openai');

const auth = new google.auth.GoogleAuth({
  keyFile: 'credentials.json',
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
});

const sheets = google.sheets({ version: 'v4', auth });

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

async function readSpreadsheetData(spreadsheetId, range) {
  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range,
    });
    return response.data.values || [];
  } catch (error) {
    console.error('スプレッドシートの読み取りエラー:', error);
    throw error;
  }
}

const messageTemplates = {
  '上司': `
あなたは退職メッセージを作成するアシスタントです。
以下の情報を基に、直属の上司向けの退職メッセージを作成してください。

敬語レベル: {敬語レベル}
関係性: {関係性}
トーン: {トーン}
思い出: {思い出}
最終文言: {最終文言}

メッセージは丁寧で感謝の気持ちを込めて、今後もお世話になることを伝える内容にしてください。
`,

  '同期': `
あなたは退職メッセージを作成するアシスタントです。
以下の情報を基に、同期向けの退職メッセージを作成してください。

敬語レベル: {敬語レベル}
関係性: {関係性}
トーン: {トーン}
思い出: {思い出}
最終文言: {最終文言}

メッセージは親しみやすく、一緒に過ごした時間への感謝を込めて、今後も関係を続けたい旨を伝える内容にしてください。
`,

  '部下': `
あなたは退職メッセージを作成するアシスタントです。
以下の情報を基に、部下向けの退職メッセージを作成してください。

敬語レベル: {敬語レベル}
関係性: {関係性}
トーン: {トーン}
思い出: {思い出}
最終文言: {最終文言}

メッセージは温かみがあり、成長への期待と応援の気持ちを込めて、今後の活躍を願う内容にしてください。
`,

  'その他': `
あなたは退職メッセージを作成するアシスタントです。
以下の情報を基に、退職メッセージを作成してください。

敬語レベル: {敬語レベル}
関係性: {関係性}
トーン: {トーン}
思い出: {思い出}
最終文言: {最終文言}

メッセージは適切な敬語で、感謝の気持ちを込めて、今後もよろしくお願いしますという内容にしてください。
`
};

function getTemplate(relationship) {
  return messageTemplates[relationship] || messageTemplates['その他'];
}

function createPrompt(row) {
  const [no, 宛先, 呼び方, 敬語レベル, 関係性, トーン, 思い出, 最終文言] = row;
  const template = getTemplate(関係性);

  return template
    .replace('{敬語レベル}', 敬語レベル)
    .replace('{関係性}', 関係性)
    .replace('{トーン}', トーン)
    .replace('{思い出}', 思い出)
    .replace('{最終文言}', 最終文言);
}

async function generateMessageWithGPT(prompt) {
  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-3.5-turbo',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 300,
    });
    return completion.choices[0].message.content;
  } catch (error) {
    console.error('GPTメッセージ生成エラー:', error);
    return 'エラーが発生しました';
  }
}

async function generateMessageWithClaude(prompt) {
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-3-haiku-20240307',
        max_tokens: 300,
        messages: [{ role: 'user', content: prompt }]
      })
    });

    const data = await response.json();
    return data.content[0].text;
  } catch (error) {
    console.error('Claudeメッセージ生成エラー:', error);
    return 'エラーが発生しました';
  }
}

async function writeToSpreadsheet(spreadsheetId, range, values) {
  try {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range,
      valueInputOption: 'RAW',
      resource: { values },
    });
  } catch (error) {
    console.error('スプレッドシートの書き込みエラー:', error);
    throw error;
  }
}

async function processRetirementMessages(spreadsheetId, dataRange) {
  try {
    const data = await readSpreadsheetData(spreadsheetId, dataRange);
    const dataRows = data.slice(2);

    for (let i = 0; i < dataRows.length; i++) {
      const row = dataRows[i];
      if (row.length < 8) continue;

      console.log(`処理中: ${i + 1}/${dataRows.length} - ${row[1]}`);

      const prompt = createPrompt(row);

      const [gptMessage, claudeMessage] = await Promise.all([
        generateMessageWithGPT(prompt),
        generateMessageWithClaude(prompt)
      ]);

      const updateRange = `A${i + 3}:K${i + 3}`;
      const updatedRow = [...row, gptMessage, claudeMessage];

      await writeToSpreadsheet(spreadsheetId, updateRange, [updatedRow]);

      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    console.log('全ての退職メッセージの生成が完了しました！');
  } catch (error) {
    console.error('処理エラー:', error);
  }
}

module.exports = {
  processRetirementMessages,
  readSpreadsheetData,
  generateMessageWithGPT,
  generateMessageWithClaude,
  writeToSpreadsheet
};

if (require.main === module) {
  const spreadsheetId = process.env.SPREADSHEET_ID || 'YOUR_SPREADSHEET_ID';
  const dataRange = 'A1:K100';

  processRetirementMessages(spreadsheetId, dataRange);
}
