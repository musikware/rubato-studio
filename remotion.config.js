const {Config} = require('@remotion/cli/config');

Config.setRspack(true);
Config.overrideRspackConfig((config) => ({
  ...config,
  externals: [...(Array.isArray(config.externals) ? config.externals : []), {'node:module': 'commonjs node:module'}],
}));
Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);
