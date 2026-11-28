import './Menu.css'
import TitleLogo from './TitleLogo'

type MenuProps = {
  isLogin: boolean
  isApiAuthenticated: boolean
  isLoggingIn: boolean
  logOut: () => void
  showContent1: () => void
  showContent2: () => void
  showContent3: () => void
  showContent4: () => void
  showContent5: () => void
  showContent6: () => void
  login: () => void
}

function Menu({
  isLogin,
  isApiAuthenticated,
  isLoggingIn,
  logOut,
  showContent1,
  showContent3,
  showContent5,
  login,
}: MenuProps) {

  const contentBtns = isLogin ? (
    <div className="menu-btnsArea">
      <button className="menuBtn" type="button" onClick={showContent1} disabled={!isApiAuthenticated}>
        SPOTデータ
      </button>
      {/* <button className="menuBtn" type="button" onClick={showContent2}>
        データ詳細
      </button> */}
      <button className="menuBtn" type="button" onClick={showContent3}>
        設備一覧
      </button>
      {/* <button className="menuBtn" type="button" onClick={showContent4}>
        設備点検帳票
      </button> */}
      <button className="menuBtn" type="button" onClick={showContent5}>
        工場地図
      </button>
      {/* <button className="menuBtn" type="button" onClick={showContent6}>
        地図ビューア
      </button> */}
    </div>
  ) : null;

  const loginBtn = isLogin ? (
      <button className="menuBtn" type="button" onClick={logOut}>
        ログアウト
      </button>
    ) : (
      <button className="menuBtn" type="button" onClick={login} disabled={isLoggingIn}>
        {isLoggingIn ? 'ログイン中…' : 'ログイン'}
      </button>
    );

  return (
    <div className="menu-body">
      <br />
      <TitleLogo />
      {contentBtns}
      <div className="menu-LoginBtn">
        {loginBtn}
      </div>
    </div>
  )
}

export default Menu
