require('dotenv').config();
const { WebClient } = require('@slack/web-api');
const { google } = require('googleapis');

class SlackToSpreadsheeetProcessor {
  constructor() {
    this.slackClient = new WebClient(process.env.SLACK_BOT_TOKEN);
    this.sheets = google.sheets({ version: 'v4', auth: this.getGoogleAuth() });
  }

  getGoogleAuth() {
    const auth = new google.auth.GoogleAuth({
      keyFile: process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    return auth;
  }

  async getSlackChannelMessages(channelId, limit = 100) {
    try {
      const result = await this.slackClient.conversations.history({
        channel: channelId,
        limit: limit
      });

      return result.messages || [];
    } catch (error) {
      console.error('Error fetching Slack channel messages:', error.message);
      throw error;
    }
  }

  parseJapanDate(timestamp) {
    const date = new Date(parseFloat(timestamp) * 1000);
    const japanTime = new Date(date.getTime() + (9 * 60 * 60 * 1000));
    return japanTime.toISOString().split('T')[0];
  }

  extractMoodEmoji(text) {
    const moodMatch = text.match(/気分[:：]\s*([^\s\n]+)/);
    return moodMatch ? moodMatch[1] : '';
  }

  processMessages(messages) {
    const processedData = [];

    messages.forEach(message => {
      if (message.text && message.text.trim()) {
        const row = [
          this.parseJapanDate(message.ts),
          this.extractMoodEmoji(message.text),
          new Date(parseFloat(message.ts) * 1000).toISOString(),
          message.text
        ];
        processedData.push(row);
      }
    });

    return processedData;
  }

  async getLatestDateFromSpreadsheet(spreadsheetId, range = 'シート1!A:A') {
    try {
      const response = await this.sheets.spreadsheets.values.get({
        spreadsheetId,
        range
      });

      const values = response.data.values;
      if (!values || values.length === 0) {
        return null;
      }

      let latestDate = null;
      for (const row of values) {
        if (row[0] && row[0].match(/^\d{4}-\d{2}-\d{2}$/)) {
          const date = new Date(row[0]);
          if (!latestDate || date > latestDate) {
            latestDate = date;
          }
        }
      }

      return latestDate ? latestDate.toISOString().split('T')[0] : null;
    } catch (error) {
      console.error('Error getting latest date from spreadsheet:', error.message);
      return null;
    }
  }

  async appendToSpreadsheet(spreadsheetId, range, data) {
    try {
      const response = await this.sheets.spreadsheets.values.append({
        spreadsheetId,
        range,
        valueInputOption: 'RAW',
        resource: {
          values: data
        }
      });

      return response.data;
    } catch (error) {
      console.error('Error appending to spreadsheet:', error.message);
      throw error;
    }
  }

  async processSlackChannelToSpreadsheet(channelId, spreadsheetId, range = 'シート1!A4:D', limit = 100) {
    try {
      const messages = await this.getSlackChannelMessages(channelId, limit);
      const processedData = this.processMessages(messages);

      if (processedData.length === 0) {
        console.log('No valid messages to process');
        return { success: true, processed: 0 };
      }

      const latestDate = await this.getLatestDateFromSpreadsheet(spreadsheetId);
      console.log(`Latest date in spreadsheet: ${latestDate}`);

      const filteredData = processedData.filter(row => {
        const messageDate = row[0];
        if (!latestDate) {
          return true;
        }
        return messageDate > latestDate;
      });

      console.log(`Filtered ${filteredData.length} new messages from ${processedData.length} total messages`);

      if (filteredData.length === 0) {
        console.log('No new messages to add (all messages are from dates already in spreadsheet)');
        return { success: true, processed: 0 };
      }

      let addedCount = 0;
      for (const messageData of filteredData) {
        await this.appendToSpreadsheet(spreadsheetId, range, [messageData]);
        addedCount++;
      }

      return {
        success: true,
        processed: addedCount
      };
    } catch (error) {
      console.error('Error processing Slack channel to spreadsheet:', error.message);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

async function main() {
  const processor = new SlackToSpreadsheeetProcessor();

  const channelId = process.env.SLACK_CHANNEL_ID;
  const spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID;
  const messageLimit = process.env.SLACK_MESSAGE_LIMIT || 100;

  if (!channelId || !spreadsheetId) {
    console.error('Missing required environment variables: SLACK_CHANNEL_ID, GOOGLE_SPREADSHEET_ID');
    return;
  }

  const result = await processor.processSlackChannelToSpreadsheet(channelId, spreadsheetId, 'シート1!A:D', messageLimit);
  console.log(JSON.stringify(result, null, 2));
}

if (require.main === module) {
  main();
}

module.exports = { SlackToSpreadsheeetProcessor };
