const fs = require('fs');
const path = require('path');
const backendPath = path.resolve(__dirname, 'Hewagri-ecommerce-Backend/ecom-kivugreen-backend-ts-main');
const configDir = path.join(backendPath, 'config');
const configPath = path.join(configDir, 'local.ts');
const content = fs.readFileSync(configPath, 'utf8');
const exportMatch = content.match(/export default\s+({[\s\S]*?});?\s*$/);
const configObj = eval('(' + exportMatch[1] + ')');
const resolved = {};
for (const [key, value] of Object.entries(configObj)) {
  if (typeof value === 'string' && value.startsWith('process.env.')) {
    const envVar = value.replace('process.env.', '').replace(/[\[\]'"\s]/g, '');
    const defaultMatch = value.match(/\|\|\s*["']([^"']*)["']/);
    resolved[key] = process.env[envVar] || (defaultMatch ? defaultMatch[1] : '');
  } else {
    resolved[key] = value;
  }
}
console.log('Resolved:', JSON.stringify(resolved, null, 2));
console.log('dbName:', resolved.dbName);