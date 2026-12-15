module.exports = ({ config }) => {
  const apiKey = process.env.GOOGLE_MAPS_ANDROID_KEY;
  if (apiKey) {
    config.android.config = { ...config.android.config, googleMaps: { apiKey } };
  }
  config.plugins = [...(config.plugins || []), "expo-notifications"];
  if (process.env.EAS_PROJECT_ID) config.extra = {...config.extra, eas:{projectId:process.env.EAS_PROJECT_ID}};
  if (process.env.GOOGLE_SERVICES_JSON) config.android.googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  return config;
};
