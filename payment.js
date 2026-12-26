/* 紜朵：下單後匯款資訊。要改帳號或期限，只改下面這段。 */
(function () {
  var PAY = '【匯款資訊】\n玉山銀行（代號 808）\n帳號：1285979159590\n請於下單後 3 天內匯款\n匯款完成後，再回傳轉帳帳號後 5 碼給我們即可～';

  var baseText = serverText;
  serverText = function (r, note) {
    return baseText(r, note) + '\n\n' + PAY;
  };

  var baseDone = done;
  done = function () {
    baseDone();
    var box = document.getElementById('orderText');
    if (!box) return;
    var info = document.createElement('div');
    info.className = 'notice';
    info.style.whiteSpace = 'pre-line';
    info.textContent = PAY;
    box.parentNode.insertBefore(info, box);
  };

  var baseCheckout = checkout;
  checkout = function () {
    baseCheckout();
    var n = document.querySelectorAll('.page .notice')[1];
    if (n) n.textContent = '本賣場為先匯款制。建立訂單後會顯示匯款資訊，請複製訂單內容傳給 LINE 小幫手；確認庫存前不算正式成立。';
  };
})();
