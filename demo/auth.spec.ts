import {test,expect} from '@playwright/test';
import {createHealer} from '../dist/fixture';
test('login smoke',async({page},info)=>{
  const name=process.env.CHANGED_UI==='1'?'Sign In':'Login';
  await page.setContent(`<form id="login-form"><button type="submit" data-testid="auth-submit">${name}</button></form><h1 hidden>Dashboard</h1><script>document.querySelector('form').onsubmit=e=>{e.preventDefault();document.querySelector('h1').hidden=false}</script>`);
  const healer=createHealer(page,info,1000);
  try {await healer.click('login-submit','button','Login');await expect(page.getByRole('heading',{name:'Dashboard'})).toBeVisible();} finally {await healer.flush();}
});
