# 期末衝刺｜突破棋

一款使用 HTML、CSS、JavaScript 與 PeerJS 1.5.5 製作的雙人棋盤遊戲。支援同一台練習與兩個瀏覽器連線對戰。

作者：資通四勤 121271026 高權伯

- [GitHub Pages 遊戲網址](https://open940112-boop.github.io/breakthrough/)
- [GitHub 原始碼](https://github.com/open940112-boop/breakthrough)

## 遊玩方式

開啟網頁後，可選「同一台練習」，或由一方開房，另一方輸入四碼房間代碼加入。開房方也可以複製邀請連結，讓對手開啟後自動加入。兩人需要能連到 PeerJS 房間服務。

點選己方考生，再點選目的格。綠點標示合法步，金色箭頭標示上一步的起點與終點。連線時雙方都按「再來一局」才會重開，下一局由另一方先走。

## 遊戲規則

1. 棋盤為 8×8，雙方各有 16 子，排在自己底線的兩排。第一局白方先走。
2. 每次向前一格，可直走或斜走到空格。斜前方有對方棋子時可斜走吃子，直走不能吃子。
3. 任一棋子抵達對方底線，或吃光對方棋子，即可獲勝。
4. 輪到的一方沒有合法步時判負。程式也會將雙方同時達成勝利條件的異常局面判為和局。

## 檔案與架構

| 檔案 | 工作 |
| --- | --- |
| `index.html` | 首頁、房間、棋盤與頁尾結構，載入 PeerJS。 |
| `style.css` | 棋盤、考生圖示、箭頭與手機版排版。 |
| `game.js` | 純函式建立棋局、驗證與套用步法、列出合法步及判定結果。 |
| `ui.js` | 畫面切換、棋盤操作、狀態與箭頭顯示，以及同一台練習。 |
| `net.js` | 建立與加入房間、交換 JSON、心跳、裁判流程及再開局投票。 |

### 開房方當裁判

開房方載入 `game.js` 並保存正式棋局。加入方點選目的格後送出 `move`，畫面等待開房方回覆。開房方檢查回合、局數、步數及棋規，合法時套用步法並在本機顯示、向加入方送出完整 `state`。不合法時回傳 `reject` 與中文原因。加入方依收到的狀態繪製棋盤、合法步和上一步箭頭。

連線後每兩秒送出 `ping`，收到後回覆 `pong`。超過六秒未收到訊息、連線關閉或收到 `bye` 時顯示離線畫面。等待對手時會嘗試重連房間服務，已建立的對戰可繼續進行。訊息只包含暱稱與遊戲資料，不傳作者署名或學號。主控台會記錄非心跳訊息。

## 訊息格式

透過 PeerJS 資料連線傳送 JSON 字串。以下範例中的座標為從 0 起算的 `row`、`col`，第一列位於棋盤上方。每則訊息都有 `type`。

| type | 誰送給誰 | 欄位 | JSON 範例 |
| --- | --- | --- | --- |
| `hello` | 雙方互送 | `nickname` 暱稱 | `{"type":"hello","nickname":"考生ABCD"}` |
| `move` | 加入方 → 開房方 | `from`、`to` 座標，`round` 局數，`ply` 已走手數 | `{"type":"move","from":{"row":1,"col":3},"to":{"row":2,"col":3},"round":1,"ply":1}` |
| `state` | 開房方 → 加入方 | `view` 包含 `game`、`result`、`legal`、`ply`、`round`、`votes`、`players` | 見下方完整範例 |
| `reject` | 開房方 → 加入方 | `reason` 中文原因 | `{"type":"reject","reason":"直走不能吃子，請斜走。"}` |
| `restart` | 加入方 → 開房方 | `round` 目前局數 | `{"type":"restart","round":1}` |
| `ping` | 雙方互送 | 無 | `{"type":"ping"}` |
| `pong` | 雙方回覆 ping | 無 | `{"type":"pong"}` |
| `bye` | 離開方 → 對手 | 無 | `{"type":"bye"}` |

`state.view.game` 包含 8×8 的 `board`、`turn`、`lastMove`。棋格值為 `white`、`black` 或 `null`。以下為第一局白方走 D2 到 D3 後的完整訊息。

```json
{
  "type": "state",
  "view": {
    "game": {
      "board": [
        [
          "black",
          "black",
          "black",
          "black",
          "black",
          "black",
          "black",
          "black"
        ],
        [
          "black",
          "black",
          "black",
          "black",
          "black",
          "black",
          "black",
          "black"
        ],
        [
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null
        ],
        [
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null
        ],
        [
          null,
          null,
          null,
          null,
          null,
          null,
          null,
          null
        ],
        [
          null,
          null,
          null,
          "white",
          null,
          null,
          null,
          null
        ],
        [
          "white",
          "white",
          "white",
          null,
          "white",
          "white",
          "white",
          "white"
        ],
        [
          "white",
          "white",
          "white",
          "white",
          "white",
          "white",
          "white",
          "white"
        ]
      ],
      "turn": "black",
      "lastMove": {
        "from": {
          "row": 6,
          "col": 3
        },
        "to": {
          "row": 5,
          "col": 3
        },
        "captured": null
      }
    },
    "result": {
      "status": "playing",
      "winner": null,
      "reason": ""
    },
    "legal": [
      {
        "from": {
          "row": 1,
          "col": 0
        },
        "to": {
          "row": 2,
          "col": 0
        }
      },
      {
        "from": {
          "row": 1,
          "col": 0
        },
        "to": {
          "row": 2,
          "col": 1
        }
      },
      {
        "from": {
          "row": 1,
          "col": 1
        },
        "to": {
          "row": 2,
          "col": 0
        }
      },
      {
        "from": {
          "row": 1,
          "col": 1
        },
        "to": {
          "row": 2,
          "col": 1
        }
      },
      {
        "from": {
          "row": 1,
          "col": 1
        },
        "to": {
          "row": 2,
          "col": 2
        }
      },
      {
        "from": {
          "row": 1,
          "col": 2
        },
        "to": {
          "row": 2,
          "col": 1
        }
      },
      {
        "from": {
          "row": 1,
          "col": 2
        },
        "to": {
          "row": 2,
          "col": 2
        }
      },
      {
        "from": {
          "row": 1,
          "col": 2
        },
        "to": {
          "row": 2,
          "col": 3
        }
      },
      {
        "from": {
          "row": 1,
          "col": 3
        },
        "to": {
          "row": 2,
          "col": 2
        }
      },
      {
        "from": {
          "row": 1,
          "col": 3
        },
        "to": {
          "row": 2,
          "col": 3
        }
      },
      {
        "from": {
          "row": 1,
          "col": 3
        },
        "to": {
          "row": 2,
          "col": 4
        }
      },
      {
        "from": {
          "row": 1,
          "col": 4
        },
        "to": {
          "row": 2,
          "col": 3
        }
      },
      {
        "from": {
          "row": 1,
          "col": 4
        },
        "to": {
          "row": 2,
          "col": 4
        }
      },
      {
        "from": {
          "row": 1,
          "col": 4
        },
        "to": {
          "row": 2,
          "col": 5
        }
      },
      {
        "from": {
          "row": 1,
          "col": 5
        },
        "to": {
          "row": 2,
          "col": 4
        }
      },
      {
        "from": {
          "row": 1,
          "col": 5
        },
        "to": {
          "row": 2,
          "col": 5
        }
      },
      {
        "from": {
          "row": 1,
          "col": 5
        },
        "to": {
          "row": 2,
          "col": 6
        }
      },
      {
        "from": {
          "row": 1,
          "col": 6
        },
        "to": {
          "row": 2,
          "col": 5
        }
      },
      {
        "from": {
          "row": 1,
          "col": 6
        },
        "to": {
          "row": 2,
          "col": 6
        }
      },
      {
        "from": {
          "row": 1,
          "col": 6
        },
        "to": {
          "row": 2,
          "col": 7
        }
      },
      {
        "from": {
          "row": 1,
          "col": 7
        },
        "to": {
          "row": 2,
          "col": 6
        }
      },
      {
        "from": {
          "row": 1,
          "col": 7
        },
        "to": {
          "row": 2,
          "col": 7
        }
      }
    ],
    "ply": 1,
    "round": 1,
    "votes": {
      "white": false,
      "black": false
    },
    "players": {
      "white": "考生ABCD",
      "black": "考生EFGH"
    }
  }
}
```

## 本機執行

在專案目錄執行 `py -3 -m http.server 8765`，開啟 `http://127.0.0.1:8765/`。用第一個視窗開房，再於第二個視窗開啟邀請連結。也可直接開啟 `index.html` 使用同一台練習。
