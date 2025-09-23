require('dotenv').config();
const { GarminConnect } = require('garmin-connect');

async function fetchGarminData(email, password) {
  try {
    console.log('Debug: Email:', email ? 'Set' : 'Not set');
    console.log('Debug: Password:', password ? 'Set' : 'Not set');

    if (!email || !password) {
      throw new Error('Email and password are required');
    }

    const GCClient = new GarminConnect();

    await GCClient.login(email, password);

    const activities = await GCClient.getActivities(0, 10);
    const userProfile = await GCClient.getUserProfile();
    const stats = await GCClient.getUserStats();

    return {
      success: true,
      data: {
        activities,
        userProfile,
        stats
      }
    };

  } catch (error) {
    console.error('Error fetching Garmin data:', error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

async function main() {
  const email = process.env.GARMIN_EMAIL;
  const password = process.env.GARMIN_PASSWORD;

  const result = await fetchGarminData(email, password);
  console.log(JSON.stringify(result, null, 2));
}

if (require.main === module) {
  main();
}

module.exports = { fetchGarminData };
