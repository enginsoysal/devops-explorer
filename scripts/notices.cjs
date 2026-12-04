const fs = require('node:fs');
const path = require('node:path');
const packages = ['react', 'react-dom', 'scheduler', 'lucide-react'];
let text = '# Third-party notices\n\nDevOps Explorer is MIT licensed. Bundled frontend dependencies retain their own licenses, reproduced below (MIT and ISC). Electron and Chromium license files are also shipped with the portable application. Build-only dependencies are recorded separately in `package-lock.json`.\n\n';
for (const name of packages) {
  const dir=path.dirname(require.resolve(name+'/package.json'));
  const pkg=JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'));
  const license=['LICENSE','LICENSE.txt','LICENSE.md'].find(f=>fs.existsSync(path.join(dir,f)));
  if (!license) throw new Error('Missing license for '+name);
  text+=`## ${name} ${pkg.version}\n\nLicense: ${pkg.license}\n\n\`\`\`text\n${fs.readFileSync(path.join(dir,license),'utf8').trim()}\n\`\`\`\n\n`;
}
fs.writeFileSync(path.resolve(__dirname,'../THIRD_PARTY_NOTICES.md'),text);
