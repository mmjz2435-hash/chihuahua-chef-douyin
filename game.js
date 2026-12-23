'use strict';
const game = require('./src/game.js');
game.start(require('./src/platform.js'), require('./src/config.js'), require('./src/core.js'),
  require('./src/layout.js'), require('./src/assets.js'), require('./src/audio.js'), require('./src/particles.js'));
