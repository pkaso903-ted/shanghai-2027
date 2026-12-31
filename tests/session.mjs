// 익명 로그인 하나를 저장해 모든 테스트가 같이 쓴다. 매번 새로 가입하면 Firebase의 IP당 가입 한도에 걸린다
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('.auth.json', import.meta.url)); // gitignore
export async function session(browser, base) {
  if (!existsSync(FILE)) {
    const ctx = await browser.newContext(), p = await ctx.newPage();
    await p.goto(`${base}?trip=test-loginsession0001`);
    await p.waitForFunction(() => /연결됨|연결 실패/.test(document.querySelector('#conn')?.textContent), null, { timeout: 20000 });
    if ((await p.locator('#conn').textContent()).includes('실패')) throw new Error('Firebase 익명 로그인 실패 (가입 한도면 1시간쯤 뒤 다시)');
    const st = await ctx.storageState({ indexedDB: true });
    writeFileSync(FILE, JSON.stringify(st.origins.flatMap(o => o.indexedDB || []).filter(d => d.name === 'firebaseLocalStorageDb')), { mode: 0o600 });
    await ctx.close();
  }
  return { cookies: [], origins: [{ origin: new URL(base).origin, localStorage: [], indexedDB: JSON.parse(readFileSync(FILE, 'utf8')) }] };
}
