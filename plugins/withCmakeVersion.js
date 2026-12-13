const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Pins the CMake used for the app's native code. The default bundles a ninja that fails on
 * Windows when build paths pass 260 characters; newer ones support long paths.
 */
module.exports = (config, { version }) =>
  withAppBuildGradle(config, (mod) => {
    const block = `    externalNativeBuild { cmake { version "${version}" } }`;
    if (!mod.modResults.contents.includes(block)) {
      mod.modResults.contents = mod.modResults.contents.replace(/^android \{$/m, `$&\n${block}`);
    }
    return mod;
  });
