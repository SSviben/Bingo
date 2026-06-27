const fs = require('fs');
const path = require('path');

// Define directories to copy from
const directories = [
  { src: 'src/database', dist: 'dist/database' },
  { src: 'src/config', dist: 'dist/config' },
];

directories.forEach(({ src, dist }) => {
  if (fs.existsSync(src)) {
    fs.readdirSync(src).forEach(file => {
      if (file.endsWith('.js') || file.endsWith('.json')) {
        const srcPath = path.join(src, file);
        const distPath = path.join(dist, file);

        if (!fs.existsSync(dist)) {
          fs.mkdirSync(dist, { recursive: true });
        }

        fs.copyFileSync(srcPath, distPath);
        console.log(`Copied ${srcPath} to ${distPath}`);
      }
    });
  } else {
    console.log(`Source directory ${src} does not exist`);
  }
});
