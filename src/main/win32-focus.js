// Native Win32 keystroke simulation and keyboard hook via koffi FFI.
// No subprocesses, no VBScript, no PowerShell — direct user32.dll calls.

let available = false;
let koffiLib = null;
let keybd_event;
let GetAsyncKeyState;

// Hook-related bindings (populated in try block)
let SetWindowsHookExW_fn;
let CallNextHookEx_fn;
let UnhookWindowsHookEx_fn;
let KBDLLHOOKSTRUCT;
let HOOKPROC;

try {
  if (process.platform === 'win32') {
    const koffi = require('koffi');
    koffiLib = koffi;
    const user32 = koffi.load('user32.dll');

    keybd_event = user32.func('void __stdcall keybd_event(uint8_t bVk, uint8_t bScan, uint32_t dwFlags, uintptr_t dwExtraInfo)');
    GetAsyncKeyState = user32.func('int16_t __stdcall GetAsyncKeyState(int vKey)');

    // Low-level keyboard hook bindings
    KBDLLHOOKSTRUCT = koffi.struct('KBDLLHOOKSTRUCT', {
      vkCode: 'uint32',
      scanCode: 'uint32',
      flags: 'uint32',
      time: 'uint32',
      dwExtraInfo: 'uintptr_t'
    });

    HOOKPROC = koffi.proto('intptr_t __stdcall HOOKPROC(int nCode, uintptr_t wParam, void *lParam)');
    SetWindowsHookExW_fn = user32.func('void * __stdcall SetWindowsHookExW(int, HOOKPROC *, void *, uint32)');
    CallNextHookEx_fn = user32.func('intptr_t __stdcall CallNextHookEx(void *, int, uintptr_t, void *)');
    UnhookWindowsHookEx_fn = user32.func('int __stdcall UnhookWindowsHookEx(void *)');

    available = true;
    console.log('win32-focus: koffi loaded, native paste enabled');
  }
} catch (err) {
  console.warn('win32-focus: koffi not available:', err.message);
}

// Key constants
const VK_ESCAPE = 0x1B;
const VK_SHIFT = 0x10;
const VK_CONTROL = 0x11;
const VK_MENU = 0x12;       // Alt key
const VK_V = 0x56;
const KEYEVENTF_KEYUP = 0x0002;

// Hook constants
const WH_KEYBOARD_LL = 13;
const WM_KEYDOWN = 0x0100;
const LLKHF_INJECTED = 0x10;

// Hook state
let hookHandle = null;
let hookCbRef = null;       // prevent GC of koffi callback
let hookOpts = null;        // { onShowPanel, onPasteAndHide, onHidePanel, isPopupVisible }

function isKeyHeld(vk) {
  return (GetAsyncKeyState(vk) & 0x8000) !== 0;
}

// Wait for all modifier keys to be physically released, then simulate Ctrl+V.
// Returns a Promise that resolves once the paste keystroke has been sent.
function waitAndPaste() {
  if (!available) return Promise.resolve(false);

  return new Promise((resolve) => {
    let attempts = 0;
    const maxAttempts = 50; // 50 * 20ms = 1 second max wait

    function check() {
      attempts++;
      if (attempts > maxAttempts || (!isKeyHeld(VK_SHIFT) && !isKeyHeld(VK_CONTROL) && !isKeyHeld(VK_MENU))) {
        // All modifiers released (or timed out) — send Ctrl+V
        keybd_event(VK_CONTROL, 0, 0, 0);
        keybd_event(VK_V, 0, 0, 0);
        keybd_event(VK_V, 0, KEYEVENTF_KEYUP, 0);
        keybd_event(VK_CONTROL, 0, KEYEVENTF_KEYUP, 0);
        resolve(true);
      } else {
        setTimeout(check, 20);
      }
    }

    check();
  });
}

// Install a low-level keyboard hook to intercept Ctrl+V.
// Single press: show panel.  Press again while panel open: paste item #1 & hide.
// opts: { onShowPanel(), onPasteAndHide(), isPopupVisible() }
function installCtrlVHook(opts) {
  if (!available || hookHandle) return false;
  hookOpts = opts;

  const hookProc = function (nCode, wParam, lParam) {
    try {
      if (nCode >= 0) {
        const vkCode = koffiLib.decode(lParam, 0, 'uint32');
        const flags = koffiLib.decode(lParam, 8, 'uint32');

        // Skip injected keystrokes (our own simulated Ctrl+V via keybd_event)
        if (flags & LLKHF_INJECTED) {
          return CallNextHookEx_fn(null, nCode, wParam, lParam);
        }

        if (wParam === WM_KEYDOWN) {
          const visible = hookOpts.isPopupVisible();

          // Escape while panel is open → hide panel
          if (vkCode === VK_ESCAPE && visible) {
            console.log('[hook] Escape pressed, panel visible → hiding');
            setImmediate(() => hookOpts.onHidePanel());
            return 1; // block
          }

          // Ctrl+V keydown (no Shift, no Alt)
          if (vkCode === VK_V &&
              isKeyHeld(VK_CONTROL) && !isKeyHeld(VK_SHIFT) && !isKeyHeld(VK_MENU)) {

            if (visible) {
              console.log('[hook] Ctrl+V pressed, panel visible → paste & hide');
              setImmediate(() => hookOpts.onPasteAndHide());
            } else {
              console.log('[hook] Ctrl+V pressed, panel hidden → showing');
              setImmediate(() => hookOpts.onShowPanel());
            }
            return 1; // block — don't let the normal Ctrl+V through
          }
        }
      }
    } catch (e) {
      console.error('Keyboard hook error:', e);
    }
    return CallNextHookEx_fn(null, nCode, wParam, lParam);
  };

  hookCbRef = koffiLib.register(hookProc, koffiLib.pointer(HOOKPROC));
  hookHandle = SetWindowsHookExW_fn(WH_KEYBOARD_LL, hookCbRef, null, 0);

  if (!hookHandle) {
    console.error('Failed to install Ctrl+V keyboard hook');
    koffiLib.unregister(hookCbRef);
    hookCbRef = null;
    return false;
  }

  console.log('Ctrl+V double-tap hook installed');
  return true;
}

function removeCtrlVHook() {
  if (hookHandle) {
    UnhookWindowsHookEx_fn(hookHandle);
    hookHandle = null;
  }
  if (hookCbRef) {
    koffiLib.unregister(hookCbRef);
    hookCbRef = null;
  }
  hookOpts = null;
}

module.exports = {
  get available() { return available; },
  waitAndPaste,
  installCtrlVHook,
  removeCtrlVHook
};
