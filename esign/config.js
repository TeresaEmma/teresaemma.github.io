// 線上簽核系統 連線設定
// 這兩個值本來就是給網頁公開使用的（安全由資料庫的權限規則保護），可以放在 GitHub。
// 絕對不要把 service_role / secret 金鑰放進這個檔案。
window.ESIGN_CONFIG = {
  SUPABASE_URL: 'https://fnrrbuzmubzsrtglmyzm.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZucnJidXptdWJ6c3J0Z2xteXptIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5NzcwMDUsImV4cCI6MjExMjU1MzAwNX0.N23PeZCNRGI8GE5go24aU_xsBRmynAAumt3jOh32mu8',
  // 登入帳號（工號）會在系統內部轉成「工號@這個網域」，不會真的寄信。設定後不要再改。
  LOGIN_DOMAIN: 'esign.local'
};
