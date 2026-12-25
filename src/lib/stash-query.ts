/* 帶著篩選條件的網址直接開頁時，Next 16.2 會把「/songs?role=cw」記成 /songs 的網址，
   之後按導覽列或分頁都會回到帶條件的那一個（連播放視窗都會再跳出來）。
   所以在 Next 啟動之前先把 ? 後面收起來，等它記好乾淨的網址，再由 useQuery 放回去。
   Next 修好之後，這個檔和用到它的地方可以一起刪掉 */
export const STASH_QUERY_SCRIPT = `if(location.search&&/\\/songs(\\/|$)/.test(location.pathname)){window.__stashedQuery=location.search;history.replaceState(history.state,"",location.pathname+location.hash)}`;

declare global {
  interface Window {
    __stashedQuery?: string;
  }
}
