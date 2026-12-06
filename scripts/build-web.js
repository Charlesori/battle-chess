// Copies the game into www/ with local copies of three.js and Firebase, so the app works without a CDN.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), src = path.join(root, 'src'), www = path.join(root, 'www');
fs.rmSync(www, { recursive: true, force: true });
fs.cpSync(src, www, { recursive: true });
const lib = {
  'three.module.js': 'node_modules/three/build/three.module.js',
  'addons/loaders/GLTFLoader.js': 'node_modules/three/examples/jsm/loaders/GLTFLoader.js',
  'addons/utils/BufferGeometryUtils.js': 'node_modules/three/examples/jsm/utils/BufferGeometryUtils.js',
  'addons/utils/SkeletonUtils.js': 'node_modules/three/examples/jsm/utils/SkeletonUtils.js',
  'addons/environments/RoomEnvironment.js': 'node_modules/three/examples/jsm/environments/RoomEnvironment.js',
  'addons/geometries/RoundedBoxGeometry.js': 'node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js',
  'addons/libs/meshopt_decoder.module.js': 'node_modules/three/examples/jsm/libs/meshopt_decoder.module.js',
  'firebase-app-compat.js': 'node_modules/firebase/firebase-app-compat.js',
  'firebase-auth-compat.js': 'node_modules/firebase/firebase-auth-compat.js',
  'firebase-firestore-compat.js': 'node_modules/firebase/firebase-firestore-compat.js',
};
for (const [n, p] of Object.entries(lib)) { const out = path.join(www, 'lib', n); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.copyFileSync(path.join(root, p), out); }
fs.writeFileSync(path.join(www, 'version.js'), 'window.APP_VERSION = ' + (parseInt(process.env.BUILD_NUMBER, 10) || 0) + ';\nwindow.UPDATE_REPO = "Charlesori/battle-chess";\n');
console.log('www built:', fs.readdirSync(www).join(', '));
