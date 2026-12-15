module.exports = ({ config }) => {
  const apiKey = process.env.GOOGLE_MAPS_ANDROID_KEY;
  if (apiKey) {
    config.android.config = { ...config.android.config, googleMaps: { apiKey } };
  }
  return config;
};
