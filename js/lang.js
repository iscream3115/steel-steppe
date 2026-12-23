'use strict';
// 언어 고르기. 번역은 js/l_<언어>.js 의 사전에 있고, 열쇠는 한국어 원문이다 ({0}, {1}은 끼워 넣는 값).
const LANG_LIST = [['ko', '한국어'], ['en', 'English'], ['ru', 'Русский'], ['zh', '简体中文'], ['ja', '日本語']], LANGS = {};
const LANG = (() => {
  const ok = v => LANG_LIST.some(q => q[0] === v) && v; let s = null; try { s = localStorage.getItem('steppe.lang'); } catch (e) { /* 저장 불가 환경 */ }
  return ok(new URLSearchParams(location.search).get('lang')) || ok(s) || (navigator.languages || [navigator.language || 'en']).map(v => ok(String(v).slice(0, 2).toLowerCase())).find(Boolean) || 'en';
})();
document.documentElement.lang = LANG === 'zh' ? 'zh-CN' : LANG;
{
  const [a, b] = { ko: ['강철 초원', '불러오는 중입니다. 처음에는 약 60MB를 내려받아 시간이 걸릴 수 있습니다.'], en: ['Steel Steppe', 'Loading. The first visit downloads about 60 MB, so it may take a while.'], ru: ['Стальная степь', 'Загрузка. При первом запуске скачивается около 60 МБ, это может занять время.'], zh: ['钢铁草原', '正在加载。首次打开需要下载约 60 MB，请稍候。'], ja: ['鋼鉄の草原', '読み込み中です。初回は約60MBをダウンロードするため、時間がかかることがあります。'] }[LANG];
  document.querySelector('#menu h1').textContent = document.title = a; document.querySelector('#menu p').textContent = b;
}
