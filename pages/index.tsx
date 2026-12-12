// pages/index.tsx （最小テストコード）

import React from 'react';

export default function Home() {
  return (
    <div style={{ padding: '50px', textAlign: 'center', fontSize: '32px', fontFamily: 'sans-serif' }}>
      <h1>テスト成功！</h1>
      <p>これが表示されたらPages RouterはOKです</p>
      <p>次に元の機能を追加していきましょう</p>
    </div>
  );
}