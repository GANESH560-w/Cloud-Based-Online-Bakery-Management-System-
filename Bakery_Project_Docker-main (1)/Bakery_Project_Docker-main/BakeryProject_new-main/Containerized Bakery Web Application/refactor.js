const fs = require('fs');
const files = ['product.html', 'employee_login.html', 'admin_login.html', 'admin_dashboard.html', 'js/main.js'];

files.forEach(f => {
  let content = fs.readFileSync(f, 'utf8');
  // Replace the apiBase block in HTML files
  // e.g. const apiBase = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' ? 'http://' + window.location.hostname + ':8080' : 'http://' + window.location.hostname + ':8080';
  content = content.replace(/const apiBase = window\.location\.hostname[^;]+;/g, 'const apiBase = "";');
  
  // In main.js, replace the absolute url for contact
  content = content.replace(/url:\s*'http:\/\/[0-9\.]+:[0-9]+\/api\/contact',/g, 'url: \'/api/contact\',');
  
  fs.writeFileSync(f, content);
  console.log('Processed', f);
});
