#define UNICODE
#define _UNICODE
#define COBJMACROS
#include <windows.h>
#include <shobjidl.h>
#include "WebView2.h"
#include "service.h"

#define NAME L"Qwen Atelier"
#define CLASS_NAME L"Qwen.Atelier.Desktop"
#define FOUND_SERVICE (WM_APP+1)
#define RETRY_TIMER 1

static HWND window;
static ICoreWebView2 *web;
static ICoreWebView2Controller *controller;
static WCHAR base[64];
static BOOL ready, waiting, maximized;
static ULONGLONG deadline;
static PCWSTR message=L"正在连接本地工作台…";

static void fail(PCWSTR text) {
    MessageBoxW(window,text,NAME,MB_ICONERROR|MB_OK);
    PostMessageW(window,WM_CLOSE,0,0);
}

// Keep HTTP, startup and timeouts off the WebView2 STA thread.
static DWORD WINAPI find_service(void *start) {
    INTERNET_PORT port=current_port();
    if (!port) port=17860;
    if (!is_atelier(port)) {
        port=0;
        if (start && !launch_backend()) {
            PostMessageW(window,FOUND_SERVICE,0,1);
            return 0;
        }
    }
    PostMessageW(window,FOUND_SERVICE,port,0);
    return 0;
}

static void connect_service(BOOL start) {
    KillTimer(window,RETRY_TIMER);
    if (waiting) return;
    waiting=TRUE;
    if (start) {
        deadline=GetTickCount64()+30000;
        message=L"正在连接本地工作台…";
    }
    InvalidateRect(window,NULL,TRUE);
    HANDLE task=CreateThread(NULL,0,find_service,(void *)(UINT_PTR)start,0,NULL);
    if (task) CloseHandle(task);
    else fail(L"无法启动本地连接线程。");
}

static void navigate(void) {
    if (web && base[0] && FAILED(ICoreWebView2_Navigate(web,base)))
        fail(L"无法打开本地工作台。");
}

// The handlers and their vtables have static lifetime on the UI thread.
#define HANDLER(T, id, callback) \
static HRESULT STDMETHODCALLTYPE id##_query(T *self,REFIID iid,void **out) { \
    if (!out) return E_POINTER; \
    *out=NULL; \
    if (!IsEqualIID(iid,&IID_IUnknown) && !IsEqualIID(iid,&IID_##T)) return E_NOINTERFACE; \
    *out=self;return S_OK; \
} \
static ULONG STDMETHODCALLTYPE id##_ref(T *self) { (void)self;return 1; } \
static T##Vtbl id##_table={id##_query,id##_ref,id##_ref,callback}; \
static T id={&id##_table}

// Root includes the trailing slash. Disallow other ports and unrelated origins.
// Local Blob URLs are used by the card and settings export buttons.
static BOOL allowed(PCWSTR url) {
    if (!url || !base[0]) return FALSE;
    if (!wcsncmp(url,L"blob:",5)) url+=5;
    return !wcsncmp(url,base,wcslen(base));
}

static HRESULT STDMETHODCALLTYPE starting(ICoreWebView2NavigationStartingEventHandler *self,
        ICoreWebView2 *sender, ICoreWebView2NavigationStartingEventArgs *args) {
    PWSTR url=NULL;
    ICoreWebView2NavigationStartingEventArgs_get_Uri(args,&url);
    if (!allowed(url)) ICoreWebView2NavigationStartingEventArgs_put_Cancel(args,TRUE);
    CoTaskMemFree(url);
    return S_OK;
}
HANDLER(ICoreWebView2NavigationStartingEventHandler,on_start,starting);

static HRESULT STDMETHODCALLTYPE popup(ICoreWebView2NewWindowRequestedEventHandler *self,
        ICoreWebView2 *sender, ICoreWebView2NewWindowRequestedEventArgs *args) {
    PWSTR url=NULL;
    BOOL user=FALSE;
    ICoreWebView2NewWindowRequestedEventArgs_get_Uri(args,&url);
    ICoreWebView2NewWindowRequestedEventArgs_get_IsUserInitiated(args,&user);
    // Leave the user-requested local full-size image to WebView2's built-in viewer.
    if (!user || !allowed(url)) ICoreWebView2NewWindowRequestedEventArgs_put_Handled(args,TRUE);
    CoTaskMemFree(url);
    return S_OK;
}
HANDLER(ICoreWebView2NewWindowRequestedEventHandler,on_popup,popup);

static void resize(void) {
    if (!controller) return;
    RECT rect;
    GetClientRect(window,&rect);
    ICoreWebView2Controller_put_Bounds(controller,rect);
    ICoreWebView2Controller_put_IsVisible(controller,ready && !IsIconic(window));
}

static HRESULT STDMETHODCALLTYPE completed(ICoreWebView2NavigationCompletedEventHandler *self,
        ICoreWebView2 *sender, ICoreWebView2NavigationCompletedEventArgs *args) {
    BOOL success=FALSE;
    ICoreWebView2NavigationCompletedEventArgs_get_IsSuccess(args,&success);
    if (success) {
        ready=TRUE;
        resize();
        if (GetForegroundWindow()==window)
            ICoreWebView2Controller_MoveFocus(controller,COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
    } else if (!ready) {
        base[0]=0;
        SetTimer(window,RETRY_TIMER,1000,NULL);
    }
    return S_OK;
}
HANDLER(ICoreWebView2NavigationCompletedEventHandler,on_complete,completed);

static HRESULT STDMETHODCALLTYPE controller_ready(ICoreWebView2CreateCoreWebView2ControllerCompletedHandler *self,
        HRESULT hr, ICoreWebView2Controller *view) {
    if (FAILED(hr) || !view) { fail(L"无法创建工作台窗口。");return S_OK; }
    controller=view;
    ICoreWebView2Controller_AddRef(controller);
    resize();
    if (FAILED(ICoreWebView2Controller_get_CoreWebView2(controller,&web))) {
        fail(L"无法初始化工作台。");return S_OK;
    }
    ICoreWebView2Settings *settings=NULL;
    if (SUCCEEDED(ICoreWebView2_get_Settings(web,&settings))) {
        ICoreWebView2Settings_put_IsStatusBarEnabled(settings,FALSE);
        ICoreWebView2Settings_put_AreDevToolsEnabled(settings,FALSE);
        ICoreWebView2Settings_put_AreHostObjectsAllowed(settings,FALSE);
        ICoreWebView2Settings_put_IsWebMessageEnabled(settings,FALSE);
        ICoreWebView2Settings_Release(settings);
    }
    EventRegistrationToken token;
    if (FAILED(ICoreWebView2_add_NavigationStarting(web,&on_start,&token)) ||
        FAILED(ICoreWebView2_add_NewWindowRequested(web,&on_popup,&token)) ||
        FAILED(ICoreWebView2_add_NavigationCompleted(web,&on_complete,&token))) {
        fail(L"无法连接工作台窗口事件。");return S_OK;
    }
    navigate();
    return S_OK;
}
HANDLER(ICoreWebView2CreateCoreWebView2ControllerCompletedHandler,on_controller,controller_ready);

static HRESULT STDMETHODCALLTYPE environment_ready(ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler *self,
        HRESULT hr,ICoreWebView2Environment *env) {
    if (FAILED(hr) || !env || FAILED(ICoreWebView2Environment_CreateCoreWebView2Controller(env,window,&on_controller)))
        fail(L"无法创建 Microsoft Edge WebView2 运行环境，请检查运行时和数据目录。");
    return S_OK;
}
HANDLER(ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler,on_environment,environment_ready);

static BOOL placement(HWND hwnd,BOOL save) {
    WINDOWPLACEMENT wp={sizeof(wp)};
    DWORD bytes=0;
    if (save) {
        if (!GetWindowPlacement(hwnd,&wp)) return FALSE;
        wp.flags=0;
        wp.showCmd=maximized?SW_SHOWMAXIMIZED:SW_SHOWNORMAL;
    }
    HANDLE file=CreateFileW(placement_path,save?GENERIC_WRITE:GENERIC_READ,FILE_SHARE_READ,
                            NULL,save?CREATE_ALWAYS:OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,NULL);
    if (file==INVALID_HANDLE_VALUE) return FALSE;
    BOOL ok=save ? WriteFile(file,&wp,sizeof(wp),&bytes,NULL)
                 : ReadFile(file,&wp,sizeof(wp),&bytes,NULL);
    CloseHandle(file);
    if (!ok || bytes!=sizeof(wp)) return FALSE;
    if (save) return TRUE;
    if (wp.length!=sizeof(wp) || IsRectEmpty(&wp.rcNormalPosition) ||
        !MonitorFromRect(&wp.rcNormalPosition,MONITOR_DEFAULTTONULL) ||
        (wp.showCmd!=SW_SHOWNORMAL && wp.showCmd!=SW_SHOWMAXIMIZED)) return FALSE;
    return SetWindowPlacement(hwnd,&wp);
}

static LRESULT CALLBACK procedure(HWND hwnd,UINT msg,WPARAM wp,LPARAM lp) {
    switch(msg) {
    case FOUND_SERVICE:
        waiting=FALSE;
        if (wp) {
            StringCchPrintfW(base,ARRAYSIZE(base),L"http://127.0.0.1:%u/",(UINT)wp);
            navigate();
        } else if (lp || GetTickCount64()>=deadline) {
            message=lp ? L"找不到启动程序，请检查工作台目录和 Python 环境。按 F5 重试。"
                       : L"本地工作台暂时没有响应。请检查服务后按 F5 重试。";
            InvalidateRect(hwnd,NULL,TRUE);
        } else {
            SetTimer(hwnd,RETRY_TIMER,550,NULL);
        }
        return 0;
    case WM_TIMER:
        if (wp==RETRY_TIMER) { connect_service(FALSE);return 0; }
        break;
    case WM_KEYDOWN:
        if (!ready && wp==VK_F5) { connect_service(TRUE);return 0; }
        break;
    case WM_PAINT: {
        PAINTSTRUCT ps;
        HDC dc=BeginPaint(hwnd,&ps);
        if (!ready) {
            RECT rect;
            GetClientRect(hwnd,&rect);
            SetBkMode(dc,TRANSPARENT);
            SetTextColor(dc,RGB(223,219,248));
            SelectObject(dc,GetStockObject(DEFAULT_GUI_FONT));
            DrawTextW(dc,message,-1,&rect,DT_CENTER|DT_VCENTER|DT_SINGLELINE|DT_NOPREFIX);
        }
        EndPaint(hwnd,&ps);
        return 0;
    }
    case WM_MOVE:
        if (controller) ICoreWebView2Controller_NotifyParentWindowPositionChanged(controller);
        return 0;
    case WM_SIZE:
        if (wp!=SIZE_MINIMIZED) maximized=wp==SIZE_MAXIMIZED;
        resize();
        return 0;
    case WM_GETMINMAXINFO: {
        MINMAXINFO *info=(MINMAXINFO*)lp;
        UINT dpi=GetDpiForWindow(hwnd);
        info->ptMinTrackSize.x=MulDiv(640,dpi,96);
        info->ptMinTrackSize.y=MulDiv(450,dpi,96);
        return 0;
    }
    case WM_DPICHANGED: {
        RECT *r=(RECT*)lp;
        SetWindowPos(hwnd,NULL,r->left,r->top,r->right-r->left,r->bottom-r->top,SWP_NOZORDER|SWP_NOACTIVATE);
        return 0;
    }
    case WM_SETFOCUS:
        if (controller && ready)
            ICoreWebView2Controller_MoveFocus(controller,COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        return 0;
    case WM_CLOSE:
        placement(hwnd,TRUE);
        break;
    case WM_DESTROY:
        KillTimer(hwnd,RETRY_TIMER);
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(hwnd,msg,wp,lp);
}

int WINAPI wWinMain(HINSTANCE instance,HINSTANCE previous,PWSTR cmd,int show) {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    SetCurrentProcessExplicitAppUserModelID(L"Qwen.Atelier.Local");
    HANDLE mutex=CreateMutexW(NULL,FALSE,L"Local\\Qwen.Atelier.Desktop.Window");
    if (!mutex) return 1;
    if (GetLastError()==ERROR_ALREADY_EXISTS) {
        HWND original=NULL;
        for (int i=0;i<50 && !original;i++) {
            original=FindWindowW(CLASS_NAME,NULL);
            if (!original) Sleep(30);
        }
        if (original) {
            if (IsIconic(original)) ShowWindowAsync(original,SW_RESTORE);
            SetForegroundWindow(original);
        }
        CloseHandle(mutex);
        return 0;
    }
    if (FAILED(CoInitializeEx(NULL,COINIT_APARTMENTTHREADED))) return 1;
    if (!make_paths()) {
        MessageBoxW(NULL,L"无法打开工作台的 data 目录。请从项目的 desktop 文件夹运行。",NAME,MB_ICONERROR);
        return 1;
    }
    WNDCLASSEXW wc={sizeof(wc)};
    wc.hInstance=instance;
    wc.lpszClassName=CLASS_NAME;
    wc.lpfnWndProc=procedure;
    wc.hCursor=LoadCursorW(NULL,IDC_ARROW);
    wc.hIcon=LoadIconW(instance,MAKEINTRESOURCEW(1));
    wc.hIconSm=(HICON)LoadImageW(instance,MAKEINTRESOURCEW(1),IMAGE_ICON,
        GetSystemMetrics(SM_CXSMICON),GetSystemMetrics(SM_CYSMICON),LR_SHARED);
    wc.hbrBackground=CreateSolidBrush(RGB(24,22,36));
    if (!RegisterClassExW(&wc)) return 1;
    UINT dpi=GetDpiForSystem();
    RECT area;
    SystemParametersInfoW(SPI_GETWORKAREA,0,&area,0);
    int w=min(MulDiv(1440,dpi,96),area.right-area.left);
    int h=min(MulDiv(960,dpi,96),area.bottom-area.top);
    window=CreateWindowExW(0,CLASS_NAME,NAME,WS_OVERLAPPEDWINDOW|WS_CLIPCHILDREN,
        (area.left+area.right-w)/2,(area.top+area.bottom-h)/2,w,h,NULL,NULL,instance,NULL);
    if (!window) return 1;
    if (show!=SW_SHOWNORMAL || !placement(window,FALSE)) ShowWindow(window,show);
    UpdateWindow(window);
    connect_service(TRUE);
    if (FAILED(CreateCoreWebView2EnvironmentWithOptions(NULL,profile,NULL,&on_environment)))
        fail(L"请检查本机是否已安装 Microsoft Edge WebView2 运行时。");
    MSG event={0};
    while (GetMessageW(&event,NULL,0,0)>0) {
        TranslateMessage(&event);
        DispatchMessageW(&event);
    }
    if (controller) ICoreWebView2Controller_Close(controller);
    if (web) ICoreWebView2_Release(web);
    if (controller) ICoreWebView2Controller_Release(controller);
    CoUninitialize();
    CloseHandle(mutex);
    return (int)event.wParam;
}
