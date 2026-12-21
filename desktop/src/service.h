// The backend owns the model, the URL file and the server mutex. Only probe its
// session endpoint. A window closing never sends a shutdown or unload request.
#pragma once
#include <winhttp.h>
#include <shlwapi.h>
#include <strsafe.h>
#include <stdlib.h>

static WCHAR project[MAX_PATH], profile[MAX_PATH], placement_path[MAX_PATH];

static BOOL make_paths(void) {
    DWORD n = GetModuleFileNameW(NULL, project, ARRAYSIZE(project));
    if (!n || n >= ARRAYSIZE(project) ||
        !PathRemoveFileSpecW(project) || !PathRemoveFileSpecW(project)) return FALSE;
    WCHAR dir[MAX_PATH];
    if (!PathCombineW(dir, project, L"data") ||
        (!CreateDirectoryW(dir, NULL) && GetLastError()!=ERROR_ALREADY_EXISTS) ||
        !PathAppendW(dir,L"desktop") ||
        (!CreateDirectoryW(dir, NULL) && GetLastError()!=ERROR_ALREADY_EXISTS)) return FALSE;
    return PathCombineW(profile,dir,L"WebView2") &&
           PathCombineW(placement_path,dir,L"window.bin");
}

// Accept only the numeric port part of the launcher's exact loopback address.
static INTERNET_PORT current_port(void) {
    WCHAR file[MAX_PATH];
    if (!PathCombineW(file,project,L"data\\server-url.txt")) return 0;
    HANDLE stream = CreateFileW(file,GENERIC_READ,FILE_SHARE_READ|FILE_SHARE_WRITE|FILE_SHARE_DELETE,
                                NULL,OPEN_EXISTING,FILE_ATTRIBUTE_NORMAL,NULL);
    if (stream==INVALID_HANDLE_VALUE) return 0;
    char value[64]={0}, *end;
    const char prefix[]="http://127.0.0.1:";
    DWORD length=0;
    BOOL ok=ReadFile(stream,value,sizeof(value)-1,&length,NULL);
    CloseHandle(stream);
    if (!ok || length>=sizeof(value)-1 || strncmp(value,prefix,sizeof(prefix)-1)) return 0;
    char *digits=value+sizeof(prefix)-1;
    size_t count=strspn(digits,"0123456789");
    if (!count || count>5) return 0;
    unsigned long port=strtoul(digits,&end,10);
    if (end+strspn(end,"\r\n")!=value+length || port>65535) return 0;
    return (INTERNET_PORT)port;
}

static BOOL is_atelier(INTERNET_PORT port) {
    HINTERNET session=WinHttpOpen(L"QwenAtelier/1.0",WINHTTP_ACCESS_TYPE_NO_PROXY,
                                  WINHTTP_NO_PROXY_NAME,WINHTTP_NO_PROXY_BYPASS,0);
    if (!session) return FALSE;
    WinHttpSetTimeouts(session,1000,1000,1500,1800);
    HINTERNET host=WinHttpConnect(session,L"127.0.0.1",port,0);
    HINTERNET req=host ? WinHttpOpenRequest(host,L"GET",L"/api/session",NULL,
                                           WINHTTP_NO_REFERER,WINHTTP_DEFAULT_ACCEPT_TYPES,0) : NULL;
    DWORD status=0, size=sizeof(status), flags=WINHTTP_DISABLE_REDIRECTS|WINHTTP_DISABLE_COOKIES;
    char response[4096]={0};
    BOOL matched=FALSE;
    if (req && WinHttpSetOption(req,WINHTTP_OPTION_DISABLE_FEATURE,&flags,sizeof(flags)) &&
        WinHttpSendRequest(req,WINHTTP_NO_ADDITIONAL_HEADERS,0,NULL,0,0,0) &&
        WinHttpReceiveResponse(req,NULL) &&
        WinHttpQueryHeaders(req,WINHTTP_QUERY_STATUS_CODE|WINHTTP_QUERY_FLAG_NUMBER,
                            WINHTTP_HEADER_NAME_BY_INDEX,&status,&size,WINHTTP_NO_HEADER_INDEX) &&
        status==200) {
        DWORD used=0, got=0;
        while (used<sizeof(response)-1 &&
               WinHttpReadData(req,response+used,(DWORD)sizeof(response)-1-used,&got) && got) {
            used+=got;
            if (strstr(response,"\"app\":\"Qwen Atelier\"") && strstr(response,"\"token\":\"")) {
                matched=TRUE;
                break;
            }
        }
    }
    SecureZeroMemory(response,sizeof(response));
    if (req) WinHttpCloseHandle(req);
    if (host) WinHttpCloseHandle(host);
    WinHttpCloseHandle(session);
    return matched;
}

static BOOL launch_backend(void) {
    WCHAR python[MAX_PATH], script[MAX_PATH], cmd[2*MAX_PATH+64];
    if (!PathCombineW(python,project,L".venv\\Scripts\\python.exe") ||
        !PathCombineW(script,project,L"run.py") ||
        !PathFileExistsW(script) ||
        FAILED(StringCchPrintfW(cmd,ARRAYSIZE(cmd),L"\"%s\" \"%s\" --no-browser",python,script))) return FALSE;
    STARTUPINFOW start={0};
    start.cb=sizeof(start);
    PROCESS_INFORMATION proc={0};
    if (!CreateProcessW(python,cmd,NULL,NULL,FALSE,CREATE_NO_WINDOW,NULL,project,&start,&proc)) return FALSE;
    CloseHandle(proc.hThread);
    CloseHandle(proc.hProcess);
    return TRUE;
}
