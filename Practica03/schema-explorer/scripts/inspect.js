const fs = require('fs');
const s = fs.readFileSync('C:/Users/ti_la/Desktop/db_test_7bb.sql', 'utf8');
for (const name of ['tbd_products_categories', 'tbd_address_components', 'tbd_carts_items']) {
  const a = s.indexOf('CREATE TABLE `' + name + '`');
  const b = s.indexOf(') ENGINE', a);
  console.log('\n===== ' + name + ' =====\n' + s.slice(a, b + 90));
}
