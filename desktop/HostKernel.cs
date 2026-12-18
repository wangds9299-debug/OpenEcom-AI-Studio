using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace OpenEcomAI
{
    [StructLayout(LayoutKind.Sequential)]
    internal struct RECT
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;

        public RECT(int left, int top, int right, int bottom)
        {
            Left = left;
            Top = top;
            Right = right;
            Bottom = bottom;
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    internal struct FLASHWINFO
    {
        public uint cbSize;
        public IntPtr hwnd;
        public uint dwFlags;
        public uint uCount;
        public uint dwTimeout;
    }

    // === WebView2 COM Interfaces (Exact vtable order from official WebView2.h) ===

    [ComImport, Guid("4e8a3389-c9d8-4bd2-b6b5-124fee6cc14d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler
    {
        [PreserveSig]
        int Invoke(int errorCode, [MarshalAs(UnmanagedType.Interface)] ICoreWebView2Environment createdEnvironment);
    }

    [ComImport, Guid("6c4819f3-c9b7-4260-8127-c9f5bde7f68c"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2CreateCoreWebView2ControllerCompletedHandler
    {
        [PreserveSig]
        int Invoke(int errorCode, [MarshalAs(UnmanagedType.Interface)] ICoreWebView2Controller createdController);
    }

    [ComImport, Guid("b52d71d6-c4df-4543-a90c-64a3e60f38cb"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2ZoomFactorChangedEventHandler
    {
        [PreserveSig]
        int Invoke([MarshalAs(UnmanagedType.Interface)] ICoreWebView2Controller sender, IntPtr args);
    }

    [ComImport, Guid("d4c185fe-c81c-4989-97af-2d3fa7ab5651"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2NewWindowRequestedEventHandler
    {
        [PreserveSig]
        int Invoke(
            [MarshalAs(UnmanagedType.Interface)] ICoreWebView2 sender,
            [MarshalAs(UnmanagedType.Interface)] ICoreWebView2NewWindowRequestedEventArgs args);
    }

    [ComImport, Guid("f5f2b923-953e-4042-9f95-f3a118e1afd4"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2DocumentTitleChangedEventHandler
    {
        [PreserveSig]
        int Invoke([MarshalAs(UnmanagedType.Interface)] ICoreWebView2 sender, IntPtr args);
    }

    [ComImport, Guid("9adbe429-f36d-432b-9ddc-f8881fbd76e3"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2NavigationStartingEventHandler
    {
        [PreserveSig]
        int Invoke([MarshalAs(UnmanagedType.Interface)] ICoreWebView2 sender, IntPtr args);
    }

    [ComImport, Guid("d33a35bf-1c49-4f98-93ab-006e0533fe1c"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2NavigationCompletedEventHandler
    {
        [PreserveSig]
        int Invoke([MarshalAs(UnmanagedType.Interface)] ICoreWebView2 sender, IntPtr args);
    }

    [ComImport, Guid("3c067f9f-5388-4772-8b48-79f7ef1ab37c"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2SourceChangedEventHandler
    {
        [PreserveSig]
        int Invoke([MarshalAs(UnmanagedType.Interface)] ICoreWebView2 sender, IntPtr args);
    }

    [ComImport, Guid("c79a420c-efd9-4058-9295-3e8b4bcab645"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2HistoryChangedEventHandler
    {
        [PreserveSig]
        int Invoke([MarshalAs(UnmanagedType.Interface)] ICoreWebView2 sender, IntPtr args);
    }

    [ComImport, Guid("57213f19-00e6-49fa-8e07-898ea01ecbd2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2WebMessageReceivedEventHandler
    {
        [PreserveSig]
        int Invoke(
            [MarshalAs(UnmanagedType.Interface)] ICoreWebView2 sender,
            [MarshalAs(UnmanagedType.Interface)] ICoreWebView2WebMessageReceivedEventArgs args);
    }

    [ComImport, Guid("0f99a40c-e962-4207-9e92-e3d542eff849"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2WebMessageReceivedEventArgs
    {
        [PreserveSig] int get_Source(out IntPtr source);
        [PreserveSig] int get_WebMessageAsJson(out IntPtr webMessageAsJson);
        [PreserveSig] int TryGetWebMessageAsString(out IntPtr webMessageAsString);
    }

    [ComImport, Guid("b96d755e-0319-4e92-a296-23436f46a1fc"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2Environment
    {
        [PreserveSig]
        int CreateCoreWebView2Controller(
            IntPtr parentWindow,
            [MarshalAs(UnmanagedType.Interface)] ICoreWebView2CreateCoreWebView2ControllerCompletedHandler handler);

        [PreserveSig]
        int CreateWebResourceResponse(IntPtr content, int statusCode, [MarshalAs(UnmanagedType.LPWStr)] string reasonPhrase, [MarshalAs(UnmanagedType.LPWStr)] string headers, out IntPtr response);

        [PreserveSig]
        int get_BrowserVersionString(out IntPtr versionInfo);

        [PreserveSig]
        int add_NewBrowserVersionAvailable(IntPtr eventHandler, out long token);

        [PreserveSig]
        int remove_NewBrowserVersionAvailable(long token);
    }

    [ComImport, Guid("4d00c0d1-9434-4eb6-8078-8697a560334f"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2Controller
    {
        [PreserveSig] int get_IsVisible(out int isVisible);
        [PreserveSig] int put_IsVisible(int isVisible);
        [PreserveSig] int get_Bounds(out RECT bounds);
        [PreserveSig] int put_Bounds(RECT bounds);
        [PreserveSig] int get_ZoomFactor(out double zoomFactor);
        [PreserveSig] int put_ZoomFactor(double zoomFactor);
        [PreserveSig] int add_ZoomFactorChanged([MarshalAs(UnmanagedType.Interface)] ICoreWebView2ZoomFactorChangedEventHandler eventHandler, out long token);
        [PreserveSig] int remove_ZoomFactorChanged(long token);
        [PreserveSig] int SetBoundsAndZoomFactor(RECT bounds, double zoomFactor);
        [PreserveSig] int MoveFocus(int reason);
        [PreserveSig] int add_MoveFocusRequested(IntPtr eventHandler, out long token);
        [PreserveSig] int remove_MoveFocusRequested(long token);
        [PreserveSig] int add_GotFocus(IntPtr eventHandler, out long token);
        [PreserveSig] int remove_GotFocus(long token);
        [PreserveSig] int add_LostFocus(IntPtr eventHandler, out long token);
        [PreserveSig] int remove_LostFocus(long token);
        [PreserveSig] int add_AcceleratorKeyPressed(IntPtr eventHandler, out long token);
        [PreserveSig] int remove_AcceleratorKeyPressed(long token);
        [PreserveSig] int get_ParentWindow(out IntPtr parentWindow);
        [PreserveSig] int put_ParentWindow(IntPtr parentWindow);
        [PreserveSig] int NotifyParentWindowPositionChanged();
        [PreserveSig] int Close();
        [PreserveSig] int get_CoreWebView2([MarshalAs(UnmanagedType.Interface)] out ICoreWebView2 coreWebView2);
    }

    [ComImport, Guid("e562e4f0-d7fa-43ac-8d71-c05150499f00"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2Settings
    {
        [PreserveSig] int get_IsScriptEnabled(out int isScriptEnabled);
        [PreserveSig] int put_IsScriptEnabled(int isScriptEnabled);
        [PreserveSig] int get_IsWebMessageEnabled(out int isWebMessageEnabled);
        [PreserveSig] int put_IsWebMessageEnabled(int isWebMessageEnabled);
        [PreserveSig] int get_AreDefaultScriptDialogsEnabled(out int enabled);
        [PreserveSig] int put_AreDefaultScriptDialogsEnabled(int enabled);
        [PreserveSig] int get_IsStatusBarEnabled(out int isStatusBarEnabled);
        [PreserveSig] int put_IsStatusBarEnabled(int isStatusBarEnabled);
        [PreserveSig] int get_AreDevToolsEnabled(out int areDevToolsEnabled);
        [PreserveSig] int put_AreDevToolsEnabled(int areDevToolsEnabled);
        [PreserveSig] int get_AreDefaultContextMenusEnabled(out int enabled);
        [PreserveSig] int put_AreDefaultContextMenusEnabled(int enabled);
        [PreserveSig] int get_AreHostObjectsAllowed(out int allowed);
        [PreserveSig] int put_AreHostObjectsAllowed(int allowed);
        [PreserveSig] int get_IsZoomControlEnabled(out int enabled);
        [PreserveSig] int put_IsZoomControlEnabled(int enabled);
        [PreserveSig] int get_IsBuiltInErrorPageEnabled(out int enabled);
        [PreserveSig] int put_IsBuiltInErrorPageEnabled(int enabled);
    }

    [ComImport, Guid("183e7052-1d03-43a0-ab99-98e043b66b39"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2Settings5
    {
        [PreserveSig] int get_IsScriptEnabled(out int isScriptEnabled);
        [PreserveSig] int put_IsScriptEnabled(int isScriptEnabled);
        [PreserveSig] int get_IsWebMessageEnabled(out int isWebMessageEnabled);
        [PreserveSig] int put_IsWebMessageEnabled(int isWebMessageEnabled);
        [PreserveSig] int get_AreDefaultScriptDialogsEnabled(out int enabled);
        [PreserveSig] int put_AreDefaultScriptDialogsEnabled(int enabled);
        [PreserveSig] int get_IsStatusBarEnabled(out int isStatusBarEnabled);
        [PreserveSig] int put_IsStatusBarEnabled(int isStatusBarEnabled);
        [PreserveSig] int get_AreDevToolsEnabled(out int areDevToolsEnabled);
        [PreserveSig] int put_AreDevToolsEnabled(int areDevToolsEnabled);
        [PreserveSig] int get_AreDefaultContextMenusEnabled(out int enabled);
        [PreserveSig] int put_AreDefaultContextMenusEnabled(int enabled);
        [PreserveSig] int get_AreHostObjectsAllowed(out int allowed);
        [PreserveSig] int put_AreHostObjectsAllowed(int allowed);
        [PreserveSig] int get_IsZoomControlEnabled(out int enabled);
        [PreserveSig] int put_IsZoomControlEnabled(int enabled);
        [PreserveSig] int get_IsBuiltInErrorPageEnabled(out int enabled);
        [PreserveSig] int put_IsBuiltInErrorPageEnabled(int enabled);
        [PreserveSig] int get_UserAgent(out IntPtr userAgent);
        [PreserveSig] int put_UserAgent([MarshalAs(UnmanagedType.LPWStr)] string userAgent);
        [PreserveSig] int get_AreBrowserAcceleratorKeysEnabled(out int enabled);
        [PreserveSig] int put_AreBrowserAcceleratorKeysEnabled(int enabled);
        [PreserveSig] int get_IsPasswordAutosaveEnabled(out int enabled);
        [PreserveSig] int put_IsPasswordAutosaveEnabled(int enabled);
        [PreserveSig] int get_IsGeneralAutofillEnabled(out int enabled);
        [PreserveSig] int put_IsGeneralAutofillEnabled(int enabled);
        [PreserveSig] int get_IsPinchZoomEnabled(out int enabled);
        [PreserveSig] int put_IsPinchZoomEnabled(int enabled);
    }

    [ComImport, Guid("34acb11c-fc37-4418-9132-f9c21d1eafb9"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2NewWindowRequestedEventArgs
    {
        [PreserveSig] int get_Uri(out IntPtr uri);
        [PreserveSig] int put_NewWindow(IntPtr newWindow);
        [PreserveSig] int get_NewWindow(out IntPtr newWindow);
        [PreserveSig] int put_Handled(int handled);
        [PreserveSig] int get_Handled(out int handled);
        [PreserveSig] int get_IsUserInitiated(out int isUserInitiated);
        [PreserveSig] int GetDeferral(out IntPtr deferral);
        [PreserveSig] int get_WindowFeatures(out IntPtr value);
    }

    [ComImport, Guid("76eceacb-0462-4d94-ac83-423a6793775e"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface ICoreWebView2
    {
        [PreserveSig] int get_Settings([MarshalAs(UnmanagedType.Interface)] out ICoreWebView2Settings settings);
        [PreserveSig] int get_Source(out IntPtr uri);
        [PreserveSig] int Navigate([MarshalAs(UnmanagedType.LPWStr)] string uri);
        [PreserveSig] int NavigateToString([MarshalAs(UnmanagedType.LPWStr)] string htmlContent);
        [PreserveSig] int add_NavigationStarting([MarshalAs(UnmanagedType.Interface)] ICoreWebView2NavigationStartingEventHandler handler, out long token);
        [PreserveSig] int remove_NavigationStarting(long token);
        [PreserveSig] int add_ContentLoading(IntPtr handler, out long token);
        [PreserveSig] int remove_ContentLoading(long token);
        [PreserveSig] int add_SourceChanged([MarshalAs(UnmanagedType.Interface)] ICoreWebView2SourceChangedEventHandler handler, out long token);
        [PreserveSig] int remove_SourceChanged(long token);
        [PreserveSig] int add_HistoryChanged([MarshalAs(UnmanagedType.Interface)] ICoreWebView2HistoryChangedEventHandler handler, out long token);
        [PreserveSig] int remove_HistoryChanged(long token);
        [PreserveSig] int add_NavigationCompleted([MarshalAs(UnmanagedType.Interface)] ICoreWebView2NavigationCompletedEventHandler handler, out long token);
        [PreserveSig] int remove_NavigationCompleted(long token);
        [PreserveSig] int add_FrameNavigationStarting(IntPtr handler, out long token);
        [PreserveSig] int remove_FrameNavigationStarting(long token);
        [PreserveSig] int add_FrameNavigationCompleted(IntPtr handler, out long token);
        [PreserveSig] int remove_FrameNavigationCompleted(long token);
        [PreserveSig] int add_ScriptDialogOpening(IntPtr handler, out long token);
        [PreserveSig] int remove_ScriptDialogOpening(long token);
        [PreserveSig] int add_PermissionRequested(IntPtr handler, out long token);
        [PreserveSig] int remove_PermissionRequested(long token);
        [PreserveSig] int add_ProcessFailed(IntPtr handler, out long token);
        [PreserveSig] int remove_ProcessFailed(long token);
        [PreserveSig] int AddScriptToExecuteOnDocumentCreated([MarshalAs(UnmanagedType.LPWStr)] string javaScript, IntPtr handler);
        [PreserveSig] int RemoveScriptToExecuteOnDocumentCreated([MarshalAs(UnmanagedType.LPWStr)] string id);
        [PreserveSig] int ExecuteScript([MarshalAs(UnmanagedType.LPWStr)] string javaScript, IntPtr handler);
        [PreserveSig] int CapturePreview(int imageFormat, IntPtr imageStream, IntPtr handler);
        [PreserveSig] int Reload();
        [PreserveSig] int PostWebMessageAsJson([MarshalAs(UnmanagedType.LPWStr)] string webMessageAsJson);
        [PreserveSig] int PostWebMessageAsString([MarshalAs(UnmanagedType.LPWStr)] string webMessageAsString);
        [PreserveSig] int add_WebMessageReceived([MarshalAs(UnmanagedType.Interface)] ICoreWebView2WebMessageReceivedEventHandler handler, out long token);
        [PreserveSig] int remove_WebMessageReceived(long token);
        [PreserveSig] int CallDevToolsProtocolMethod([MarshalAs(UnmanagedType.LPWStr)] string methodName, [MarshalAs(UnmanagedType.LPWStr)] string parametersAsJson, IntPtr handler);
        [PreserveSig] int get_BrowserProcessId(out uint value);
        [PreserveSig] int get_CanGoBack(out int canGoBack);
        [PreserveSig] int get_CanGoForward(out int canGoForward);
        [PreserveSig] int GoBack();
        [PreserveSig] int GoForward();
        [PreserveSig] int GetDevToolsProtocolEventReceiver([MarshalAs(UnmanagedType.LPWStr)] string eventName, out IntPtr receiver);
        [PreserveSig] int Stop();
        [PreserveSig] int add_NewWindowRequested([MarshalAs(UnmanagedType.Interface)] ICoreWebView2NewWindowRequestedEventHandler eventHandler, out long token);
        [PreserveSig] int remove_NewWindowRequested(long token);
        [PreserveSig] int add_DocumentTitleChanged([MarshalAs(UnmanagedType.Interface)] ICoreWebView2DocumentTitleChangedEventHandler eventHandler, out long token);
        [PreserveSig] int remove_DocumentTitleChanged(long token);
        [PreserveSig] int get_DocumentTitle(out IntPtr title);
        [PreserveSig] int AddHostObjectToScript([MarshalAs(UnmanagedType.LPWStr)] string name, IntPtr obj);
        [PreserveSig] int RemoveHostObjectFromScript([MarshalAs(UnmanagedType.LPWStr)] string name);
        [PreserveSig] int OpenDevToolsWindow();
        [PreserveSig] int add_ContainsFullScreenElementChanged(IntPtr handler, out long token);
        [PreserveSig] int remove_ContainsFullScreenElementChanged(long token);
        [PreserveSig] int get_ContainsFullScreenElement(out int containsFullScreenElement);
        [PreserveSig] int add_WebResourceRequested(IntPtr handler, out long token);
        [PreserveSig] int remove_WebResourceRequested(long token);
        [PreserveSig] int AddWebResourceRequestedFilter([MarshalAs(UnmanagedType.LPWStr)] string uri, int resourceContext);
        [PreserveSig] int RemoveWebResourceRequestedFilter([MarshalAs(UnmanagedType.LPWStr)] string uri, int resourceContext);
        [PreserveSig] int add_WindowCloseRequested(IntPtr handler, out long token);
        [PreserveSig] int remove_WindowCloseRequested(long token);
    }

    internal static class NativeMethods
    {
        public const uint HWND_BROADCAST = 0xFFFF;
        public const uint ASFW_ANY = 0xFFFFFFFF;
        public const uint FLASHW_ALL = 3;
        public const uint FLASHW_TIMERNOFG = 12;
        public const int WM_HOTKEY = 0x0312;
        public const uint MOD_ALT = 0x0001;
        public const uint MOD_CONTROL = 0x0002;
        public const uint MOD_SHIFT = 0x0004;
        public const uint MOD_NOREPEAT = 0x4000;

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        public static extern bool SetDllDirectory(string lpPathName);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern uint RegisterWindowMessage(string lpString);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll")]
        public static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        public static extern bool IsChild(IntPtr hWndParent, IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool AllowSetForegroundWindow(uint dwProcessId);

        [DllImport("user32.dll")]
        public static extern bool FlashWindowEx(ref FLASHWINFO pwfi);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool UnregisterHotKey(IntPtr hWnd, int id);

        [DllImport("WebView2Loader.dll", CallingConvention = CallingConvention.StdCall, CharSet = CharSet.Unicode)]
        public static extern int GetAvailableCoreWebView2BrowserVersionString(
            string browserExecutableFolder,
            out IntPtr versionInfo);

        [DllImport("WebView2Loader.dll", CallingConvention = CallingConvention.StdCall, CharSet = CharSet.Unicode)]
        public static extern int CreateCoreWebView2EnvironmentWithOptions(
            string browserExecutableFolder,
            string userDataFolder,
            IntPtr environmentOptions,
            [MarshalAs(UnmanagedType.Interface)] ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler environmentCreatedHandler);
    }

    internal static class EmbeddedBundle
    {
        public const string ResAppZip = "OpenEcomAI.app.zip";
        public const string ResWebView2Loader = "OpenEcomAI.WebView2Loader.dll";
        public const string ResBundleStamp = "OpenEcomAI.bundle.stamp";

        public static bool HasEmbeddedApp()
        {
            Assembly asm = Assembly.GetExecutingAssembly();
            return asm.GetManifestResourceInfo(ResAppZip) != null
                && asm.GetManifestResourceInfo(ResWebView2Loader) != null;
        }

        private static string ReadBundleStamp()
        {
            try
            {
                Assembly asm = Assembly.GetExecutingAssembly();
                using (Stream s = asm.GetManifestResourceStream(ResBundleStamp))
                {
                    if (s != null)
                    {
                        using (var reader = new StreamReader(s, Encoding.UTF8))
                        {
                            string raw = (reader.ReadToEnd() ?? string.Empty).Trim();
                            string clean = Regex.Replace(raw, @"[^0-9A-Za-z._-]", "_");
                            if (!string.IsNullOrEmpty(clean)) return clean;
                        }
                    }
                }
            }
            catch { }
            return "default";
        }

        public static bool EnsureExtracted(out string runtimeDir, out string appDir, out string error)
        {
            runtimeDir = string.Empty;
            appDir = string.Empty;
            error = string.Empty;

            try
            {
                string stamp = ReadBundleStamp();
                string baseRoot = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "OpenEcomAI",
                    "runtime");
                Directory.CreateDirectory(baseRoot);

                string targetDir = Path.Combine(baseRoot, "v_" + stamp);
                string targetAppDir = Path.Combine(targetDir, "app");
                string targetLoader = Path.Combine(targetDir, "WebView2Loader.dll");
                string targetHtml = Path.Combine(targetAppDir, "index.html");
                string readyMarker = Path.Combine(targetDir, ".ready");

                if (File.Exists(readyMarker) && File.Exists(targetLoader) && File.Exists(targetHtml))
                {
                    runtimeDir = targetDir;
                    appDir = targetAppDir;
                    ScheduleOldRuntimeCleanup(baseRoot, targetDir);
                    return true;
                }

                string stagingDir = Path.Combine(baseRoot, "tmp_" + stamp + "_" + Process.GetCurrentProcess().Id);
                try { if (Directory.Exists(stagingDir)) Directory.Delete(stagingDir, true); } catch { }
                Directory.CreateDirectory(stagingDir);

                Assembly asm = Assembly.GetExecutingAssembly();

                using (Stream dllStream = asm.GetManifestResourceStream(ResWebView2Loader))
                {
                    if (dllStream == null)
                    {
                        error = "Embedded WebView2Loader.dll resource is missing.";
                        return false;
                    }
                    using (var fs = new FileStream(Path.Combine(stagingDir, "WebView2Loader.dll"), FileMode.Create, FileAccess.Write, FileShare.None))
                    {
                        dllStream.CopyTo(fs);
                    }
                }

                string stagingAppDir = Path.Combine(stagingDir, "app");
                Directory.CreateDirectory(stagingAppDir);
                string stagingAppFull = Path.GetFullPath(stagingAppDir);
                if (!stagingAppFull.EndsWith("\\")) stagingAppFull += "\\";

                using (Stream zipStream = asm.GetManifestResourceStream(ResAppZip))
                {
                    if (zipStream == null)
                    {
                        error = "Embedded app.zip resource is missing.";
                        return false;
                    }
                    using (var archive = new ZipArchive(zipStream, ZipArchiveMode.Read, false, Encoding.UTF8))
                    {
                        foreach (ZipArchiveEntry entry in archive.Entries)
                        {
                            string rel = entry.FullName.Replace('/', '\\').TrimStart('\\');
                            if (string.IsNullOrEmpty(rel)) continue;

                            string destPath = Path.GetFullPath(Path.Combine(stagingAppDir, rel));
                            if (!destPath.StartsWith(stagingAppFull, StringComparison.OrdinalIgnoreCase)) continue;

                            if (entry.FullName.EndsWith("/") || entry.FullName.EndsWith("\\"))
                            {
                                Directory.CreateDirectory(destPath);
                                continue;
                            }

                            string parent = Path.GetDirectoryName(destPath);
                            if (!string.IsNullOrEmpty(parent)) Directory.CreateDirectory(parent);

                            using (Stream es = entry.Open())
                            using (var fs = new FileStream(destPath, FileMode.Create, FileAccess.Write, FileShare.None))
                            {
                                es.CopyTo(fs);
                            }
                        }
                    }
                }

                File.WriteAllText(Path.Combine(stagingDir, ".ready"), stamp, Encoding.UTF8);

                if (Directory.Exists(targetDir))
                {
                    try { Directory.Delete(targetDir, true); } catch { }
                }

                if (!Directory.Exists(targetDir))
                {
                    Directory.Move(stagingDir, targetDir);
                }
                else
                {
                    CopyDirectoryOverwrite(stagingDir, targetDir);
                    try { Directory.Delete(stagingDir, true); } catch { }
                }

                if (!File.Exists(targetHtml) || !File.Exists(targetLoader))
                {
                    error = "Failed to extract embedded runtime files. Check disk space or security software.";
                    return false;
                }

                runtimeDir = targetDir;
                appDir = targetAppDir;
                ScheduleOldRuntimeCleanup(baseRoot, targetDir);
                return true;
            }
            catch (Exception ex)
            {
                error = "Failed to extract embedded resources: " + ex.Message;
                return false;
            }
        }

        private static void CopyDirectoryOverwrite(string srcDir, string dstDir)
        {
            Directory.CreateDirectory(dstDir);
            foreach (string file in Directory.GetFiles(srcDir))
            {
                string dest = Path.Combine(dstDir, Path.GetFileName(file));
                File.Copy(file, dest, true);
            }
            foreach (string sub in Directory.GetDirectories(srcDir))
            {
                CopyDirectoryOverwrite(sub, Path.Combine(dstDir, Path.GetFileName(sub)));
            }
        }

        public static void ScheduleOldRuntimeCleanup(string baseRoot, string keepDir)
        {
            ThreadPool.QueueUserWorkItem(_ =>
            {
                try
                {
                    if (!Directory.Exists(baseRoot)) return;
                    string keepFull = string.IsNullOrEmpty(keepDir) ? string.Empty : Path.GetFullPath(keepDir).TrimEnd('\\');
                    foreach (string dir in Directory.GetDirectories(baseRoot))
                    {
                        string name = Path.GetFileName(dir);
                        if (string.IsNullOrEmpty(name)) continue;
                        if (!name.StartsWith("v_", StringComparison.OrdinalIgnoreCase) &&
                            !name.StartsWith("tmp_", StringComparison.OrdinalIgnoreCase)) continue;
                        string full = Path.GetFullPath(dir).TrimEnd('\\');
                        if (!string.IsNullOrEmpty(keepFull) && string.Equals(full, keepFull, StringComparison.OrdinalIgnoreCase)) continue;
                        try { Directory.Delete(dir, true); } catch { }
                    }
                }
                catch { }
            });
        }
    }

    internal sealed class HotkeyConfig
    {
        public const uint DefaultModifiers = NativeMethods.MOD_CONTROL | NativeMethods.MOD_ALT;
        public const uint DefaultVk = 0x51; // 'Q'
        public const string DefaultDisplay = "Ctrl + Alt + Q";

        public bool Enabled = true;
        public uint Modifiers = DefaultModifiers;
        public uint Vk = DefaultVk;
        public string Display = DefaultDisplay;

        public static string GetConfigPath()
        {
            string dir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "OpenEcomAI");
            return Path.Combine(dir, "hotkey.json");
        }

        public static HotkeyConfig Load()
        {
            var cfg = new HotkeyConfig();
            try
            {
                string path = GetConfigPath();
                if (!File.Exists(path)) return cfg;
                string json = File.ReadAllText(path, Encoding.UTF8);

                var mEnabled = Regex.Match(json, "\"enabled\"\\s*:\\s*(true|false)", RegexOptions.IgnoreCase);
                if (mEnabled.Success) cfg.Enabled = string.Equals(mEnabled.Groups[1].Value, "true", StringComparison.OrdinalIgnoreCase);

                var mMod = Regex.Match(json, "\"modifiers\"\\s*:\\s*(\\d+)");
                uint modVal;
                if (mMod.Success && uint.TryParse(mMod.Groups[1].Value, out modVal)) cfg.Modifiers = modVal & 0x07u;

                var mVk = Regex.Match(json, "\"vk\"\\s*:\\s*(\\d+)");
                uint vkVal;
                if (mVk.Success && uint.TryParse(mVk.Groups[1].Value, out vkVal) && vkVal > 0) cfg.Vk = vkVal;

                var mDisp = Regex.Match(json, "\"display\"\\s*:\\s*\"((?:\\\\.|[^\"])*)\"");
                if (mDisp.Success)
                {
                    string d = Regex.Unescape(mDisp.Groups[1].Value);
                    if (!string.IsNullOrWhiteSpace(d)) cfg.Display = d;
                }
            }
            catch { }
            return cfg;
        }

        public void Save()
        {
            try
            {
                string path = GetConfigPath();
                string dir = Path.GetDirectoryName(path);
                if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
                string escapedDisp = (Display ?? DefaultDisplay).Replace("\\", "\\\\").Replace("\"", "\\\"");
                string json = string.Format(
                    "{{\"enabled\":{0},\"modifiers\":{1},\"vk\":{2},\"display\":\"{3}\"}}",
                    Enabled ? "true" : "false",
                    Modifiers & 0x07u,
                    Vk,
                    escapedDisp);
                File.WriteAllText(path, json, Encoding.UTF8);
            }
            catch { }
        }
    }

    internal sealed class MainForm : Form,
        ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler,
        ICoreWebView2CreateCoreWebView2ControllerCompletedHandler,
        ICoreWebView2ZoomFactorChangedEventHandler,
        ICoreWebView2NewWindowRequestedEventHandler,
        ICoreWebView2DocumentTitleChangedEventHandler,
        ICoreWebView2WebMessageReceivedEventHandler
    {
        private const int HOTKEY_ID = 0x4F45; // 'OE'
        private const string ZoomLockScript =
            "(function(){" +
            "if(window.__studioZoomLocked)return;" +
            "window.__studioZoomLocked=true;" +
            "window.addEventListener('wheel',function(e){if(e.ctrlKey||e.metaKey)e.preventDefault();},{passive:false,capture:true});" +
            "window.addEventListener('keydown',function(e){" +
            "if((e.ctrlKey||e.metaKey)&&!e.altKey){" +
            "var k=e.key,c=e.code,kc=e.keyCode||e.which;" +
            "if(k==='+'||k==='='||k==='-'||k==='_'||k==='0'||" +
            "c==='Equal'||c==='Minus'||c==='Digit0'||" +
            "c==='NumpadAdd'||c==='NumpadSubtract'||c==='Numpad0'||" +
            "kc===187||kc===189||kc===48||kc===107||kc===109||kc===96){" +
            "e.preventDefault();" +
            "}}" +
            "},true);" +
            "['gesturestart','gesturechange','gestureend'].forEach(function(ev){" +
            "window.addEventListener(ev,function(e){e.preventDefault();},{passive:false,capture:true});" +
            "});" +
            "})();";

        private readonly string _startUrl;
        private readonly string _userDataFolder;
        private readonly uint _activateMsgId;

        private ICoreWebView2Environment _environment;
        private ICoreWebView2Controller _controller;
        private ICoreWebView2 _webview;

        private NotifyIcon _trayIcon;
        private ContextMenuStrip _trayMenu;
        private ToolStripMenuItem _openMenuItem;
        private Icon _trayIconImg;
        private bool _forceExit;
        private bool _shownMinimizeTip;
        private FormWindowState _lastVisibleState = FormWindowState.Normal;
        private DateTime _lastNotifyTime = DateTime.MinValue;
        private string _lastNotifiedTitle = string.Empty;

        private HotkeyConfig _hotkeyConfig;
        private bool _hotkeyRegistered;
        private bool _hotkeyPaused;
        private string _hotkeyError = string.Empty;

        public MainForm(string startUrl, string userDataFolder, Icon appIcon, Icon trayIconImg, uint activateMsgId)
        {
            _startUrl = startUrl;
            _userDataFolder = userDataFolder;
            _activateMsgId = activateMsgId;
            _hotkeyConfig = HotkeyConfig.Load();

            Text = "OpenEcom AI Studio";
            BackColor = Color.FromArgb(247, 248, 250);
            StartPosition = FormStartPosition.CenterScreen;
            MinimumSize = new Size(960, 640);

            Rectangle workArea = Screen.PrimaryScreen.WorkingArea;
            int initW = Math.Min(1440, Math.Max(1100, (int)(workArea.Width * 0.86)));
            int initH = Math.Min(920, Math.Max(700, (int)(workArea.Height * 0.88)));
            ClientSize = new Size(initW, initH);

            if (appIcon != null)
            {
                Icon = appIcon;
            }

            InitTrayIcon(trayIconImg ?? appIcon);
        }

        private void InitTrayIcon(Icon icon)
        {
            _trayMenu = new ContextMenuStrip();
            _trayMenu.Font = new Font("Segoe UI", 9.5f, FontStyle.Regular);

            _openMenuItem = new ToolStripMenuItem("Open OpenEcom AI Studio");
            _openMenuItem.Font = new Font(_trayMenu.Font, FontStyle.Bold);
            _openMenuItem.Click += (s, e) => RestoreFromTray();

            var reloadItem = new ToolStripMenuItem("Reload Workspace");
            reloadItem.Click += (s, e) =>
            {
                RestoreFromTray();
                if (_webview != null) _webview.Reload();
            };

            var exitItem = new ToolStripMenuItem("Exit");
            exitItem.Click += (s, e) => ExitApplication();

            _trayMenu.Items.Add(_openMenuItem);
            _trayMenu.Items.Add(reloadItem);
            _trayMenu.Items.Add(new ToolStripSeparator());
            _trayMenu.Items.Add(exitItem);

            _trayIconImg = icon != null ? (Icon)icon.Clone() : (Icon)SystemIcons.Application.Clone();
            _trayIcon = new NotifyIcon();
            _trayIcon.Text = "OpenEcom AI Studio";
            _trayIcon.Icon = _trayIconImg;
            _trayIcon.ContextMenuStrip = _trayMenu;
            _trayIcon.Visible = true;

            _trayIcon.MouseUp += (s, e) =>
            {
                if (e.Button == MouseButtons.Left) RestoreFromTray();
            };
            _trayIcon.DoubleClick += (s, e) => RestoreFromTray();
            _trayIcon.BalloonTipClicked += (s, e) => RestoreFromTray();

            UpdateTrayHotkeyLabels();
        }

        private void UpdateTrayHotkeyLabels()
        {
            string compactKey = (_hotkeyConfig != null && _hotkeyConfig.Enabled && !string.IsNullOrWhiteSpace(_hotkeyConfig.Display))
                ? _hotkeyConfig.Display.Replace(" ", "")
                : string.Empty;

            if (_openMenuItem != null)
            {
                _openMenuItem.Text = string.IsNullOrEmpty(compactKey)
                    ? "Open OpenEcom AI Studio"
                    : "Open OpenEcom AI Studio (" + compactKey + ")";
            }

            if (_trayIcon != null)
            {
                string tip = string.IsNullOrEmpty(compactKey)
                    ? "OpenEcom AI Studio"
                    : "OpenEcom AI Studio (" + compactKey + ")";
                if (tip.Length > 63) tip = tip.Substring(0, 63);
                _trayIcon.Text = tip;
            }
        }

        private void ApplyGlobalHotkey()
        {
            if (!IsHandleCreated || IsDisposed) return;

            if (_hotkeyRegistered)
            {
                NativeMethods.UnregisterHotKey(Handle, HOTKEY_ID);
                _hotkeyRegistered = false;
            }

            _hotkeyError = string.Empty;
            if (_hotkeyConfig == null || !_hotkeyConfig.Enabled || _hotkeyPaused || _hotkeyConfig.Vk == 0)
            {
                UpdateTrayHotkeyLabels();
                return;
            }

            uint mods = (_hotkeyConfig.Modifiers & 0x07u) | NativeMethods.MOD_NOREPEAT;
            bool ok = NativeMethods.RegisterHotKey(Handle, HOTKEY_ID, mods, _hotkeyConfig.Vk);
            if (!ok)
            {
                ok = NativeMethods.RegisterHotKey(Handle, HOTKEY_ID, _hotkeyConfig.Modifiers & 0x07u, _hotkeyConfig.Vk);
            }

            _hotkeyRegistered = ok;
            if (!ok)
            {
                int err = Marshal.GetLastWin32Error();
                _hotkeyError = err == 1409
                    ? "Hotkey is already registered by another app. Choose a different combination."
                    : "Failed to register global hotkey (error " + err + ").";
            }

            UpdateTrayHotkeyLabels();
        }

        private void PostHotkeyStateToWeb()
        {
            if (_webview == null || _hotkeyConfig == null) return;
            try
            {
                string disp = (_hotkeyConfig.Display ?? HotkeyConfig.DefaultDisplay).Replace("\\", "\\\\").Replace("\"", "\\\"");
                string err = (_hotkeyError ?? string.Empty).Replace("\\", "\\\\").Replace("\"", "\\\"");
                string json = string.Format(
                    "{{\"type\":\"studio:hotkey-state\",\"enabled\":{0},\"modifiers\":{1},\"vk\":{2},\"display\":\"{3}\",\"registered\":{4},\"error\":\"{5}\"}}",
                    _hotkeyConfig.Enabled ? "true" : "false",
                    _hotkeyConfig.Modifiers & 0x07u,
                    _hotkeyConfig.Vk,
                    disp,
                    _hotkeyRegistered ? "true" : "false",
                    err);
                _webview.PostWebMessageAsJson(json);
            }
            catch { }
        }

        private void ToggleWindowByHotkey()
        {
            if (IsDisposed) return;
            IntPtr fg = NativeMethods.GetForegroundWindow();
            bool isForeground = Visible
                && WindowState != FormWindowState.Minimized
                && (fg == Handle || (fg != IntPtr.Zero && NativeMethods.IsChild(Handle, fg)));

            if (isForeground) HideToTray(true);
            else RestoreFromTray();
        }

        public void RestoreFromTray()
        {
            if (IsDisposed) return;
            if (!Visible) Show();

            if (WindowState == FormWindowState.Minimized)
            {
                WindowState = _lastVisibleState == FormWindowState.Maximized
                    ? FormWindowState.Maximized
                    : FormWindowState.Normal;
            }
            else if (_lastVisibleState == FormWindowState.Maximized && WindowState != FormWindowState.Maximized)
            {
                WindowState = FormWindowState.Maximized;
            }

            bool prevTopMost = TopMost;
            TopMost = true;
            TopMost = prevTopMost;
            Activate();
            NativeMethods.SetForegroundWindow(Handle);

            UpdateWebViewBounds();
            if (_controller != null) _controller.MoveFocus(0);
        }

        private void HideToTray(bool silent = false)
        {
            if (WindowState != FormWindowState.Minimized)
            {
                _lastVisibleState = WindowState;
            }

            Hide();

            if (!silent && !_shownMinimizeTip && _trayIcon != null)
            {
                _shownMinimizeTip = true;
                string hkTip = (_hotkeyConfig != null && _hotkeyConfig.Enabled && _hotkeyRegistered && !string.IsNullOrWhiteSpace(_hotkeyConfig.Display))
                    ? "Press " + _hotkeyConfig.Display + " or click the tray icon to reopen. Right-click to exit."
                    : "Click the tray icon to reopen. Right-click to exit.";
                _trayIcon.ShowBalloonTip(3000, "OpenEcom AI Studio is running in the background", hkTip, ToolTipIcon.Info);
            }
        }

        private void ExitApplication()
        {
            _forceExit = true;
            CleanupResources();
            if (!IsDisposed) Close();
            Application.ExitThread();
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            ApplyGlobalHotkey();
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            InitWebView2();
        }

        private void InitWebView2()
        {
            try
            {
                Directory.CreateDirectory(_userDataFolder);
                int hr = NativeMethods.CreateCoreWebView2EnvironmentWithOptions(null, _userDataFolder, IntPtr.Zero, this);
                if (hr < 0)
                {
                    MessageBox.Show(
                        "Failed to initialize WebView2 engine (0x" + hr.ToString("X8") + ").\nPlease install Microsoft Edge or WebView2 Runtime.",
                        "OpenEcom AI Studio",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    ExitApplication();
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Unable to start desktop window: " + ex.Message,
                    "OpenEcom AI Studio",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                ExitApplication();
            }
        }

        int ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler.Invoke(int errorCode, ICoreWebView2Environment createdEnvironment)
        {
            if (errorCode < 0 || createdEnvironment == null)
            {
                MessageBox.Show(
                    "Failed to initialize WebView2 Runtime (0x" + errorCode.ToString("X8") + ").\nPlease install Microsoft Edge or WebView2 Runtime.",
                    "OpenEcom AI Studio",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                ExitApplication();
                return 0;
            }

            _environment = createdEnvironment;
            int hr = _environment.CreateCoreWebView2Controller(Handle, this);
            if (hr < 0)
            {
                MessageBox.Show(
                    "Failed to create WebView2 controller (0x" + hr.ToString("X8") + ").",
                    "OpenEcom AI Studio",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                ExitApplication();
            }
            return 0;
        }

        int ICoreWebView2CreateCoreWebView2ControllerCompletedHandler.Invoke(int errorCode, ICoreWebView2Controller createdController)
        {
            if (errorCode < 0 || createdController == null)
            {
                MessageBox.Show(
                    "WebView2 initialization failed (0x" + errorCode.ToString("X8") + ").",
                    "OpenEcom AI Studio",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                ExitApplication();
                return 0;
            }

            _controller = createdController;
            _controller.get_CoreWebView2(out _webview);

            if (_webview != null)
            {
                ICoreWebView2Settings settings;
                if (_webview.get_Settings(out settings) >= 0 && settings != null)
                {
                    settings.put_IsScriptEnabled(1);
                    settings.put_IsWebMessageEnabled(1);
                    settings.put_AreDefaultScriptDialogsEnabled(1);
                    settings.put_IsStatusBarEnabled(0);
                    settings.put_AreDevToolsEnabled(1);
                    settings.put_AreDefaultContextMenusEnabled(1);
                    settings.put_IsZoomControlEnabled(0);
                    try
                    {
                        ICoreWebView2Settings5 settings5 = settings as ICoreWebView2Settings5;
                        if (settings5 != null) settings5.put_IsPinchZoomEnabled(0);
                    }
                    catch { }
                }
                try { _webview.AddScriptToExecuteOnDocumentCreated(ZoomLockScript, IntPtr.Zero); } catch { }

                long t1, t2, t3;
                _webview.add_NewWindowRequested(this, out t1);
                _webview.add_DocumentTitleChanged(this, out t2);
                _webview.add_WebMessageReceived(this, out t3);
            }

            try
            {
                long zoomToken;
                _controller.add_ZoomFactorChanged(this, out zoomToken);
                _controller.put_ZoomFactor(1.0);
            }
            catch { }

            UpdateWebViewBounds();
            _controller.put_IsVisible(1);

            if (_webview != null) _webview.Navigate(_startUrl);
            return 0;
        }

        int ICoreWebView2ZoomFactorChangedEventHandler.Invoke(ICoreWebView2Controller sender, IntPtr args)
        {
            try
            {
                if (sender != null)
                {
                    double zf;
                    if (sender.get_ZoomFactor(out zf) >= 0 && Math.Abs(zf - 1.0) > 0.0001)
                    {
                        sender.put_ZoomFactor(1.0);
                    }
                }
            }
            catch { }
            return 0;
        }

        int ICoreWebView2NewWindowRequestedEventHandler.Invoke(ICoreWebView2 sender, ICoreWebView2NewWindowRequestedEventArgs args)
        {
            try
            {
                IntPtr uriPtr;
                if (args.get_Uri(out uriPtr) >= 0 && uriPtr != IntPtr.Zero)
                {
                    string uri = Marshal.PtrToStringUni(uriPtr);
                    Marshal.FreeCoTaskMem(uriPtr);

                    if (!string.IsNullOrEmpty(uri) &&
                        (uri.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
                         uri.StartsWith("https://", StringComparison.OrdinalIgnoreCase)))
                    {
                        args.put_Handled(1);
                        Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true });
                    }
                }
            }
            catch { }
            return 0;
        }

        int ICoreWebView2DocumentTitleChangedEventHandler.Invoke(ICoreWebView2 sender, IntPtr args)
        {
            try
            {
                IntPtr titlePtr;
                if (sender.get_DocumentTitle(out titlePtr) >= 0 && titlePtr != IntPtr.Zero)
                {
                    string title = Marshal.PtrToStringUni(titlePtr);
                    Marshal.FreeCoTaskMem(titlePtr);

                    if (!string.IsNullOrWhiteSpace(title))
                    {
                        Text = title;
                        if (title.IndexOf("Generation Complete", StringComparison.OrdinalIgnoreCase) >= 0)
                        {
                            bool canNotify = (DateTime.Now - _lastNotifyTime).TotalSeconds > 6 || title != _lastNotifiedTitle;
                            if (!Visible && _trayIcon != null && canNotify)
                            {
                                _lastNotifyTime = DateTime.Now;
                                _lastNotifiedTitle = title;
                                _trayIcon.ShowBalloonTip(4000, "OpenEcom AI Studio", title, ToolTipIcon.Info);
                            }
                            else if (Visible && !ContainsFocus && canNotify)
                            {
                                _lastNotifyTime = DateTime.Now;
                                _lastNotifiedTitle = title;
                                var fi = new FLASHWINFO
                                {
                                    cbSize = (uint)Marshal.SizeOf(typeof(FLASHWINFO)),
                                    hwnd = Handle,
                                    dwFlags = NativeMethods.FLASHW_ALL | NativeMethods.FLASHW_TIMERNOFG,
                                    uCount = 5,
                                    dwTimeout = 0
                                };
                                NativeMethods.FlashWindowEx(ref fi);
                            }
                        }
                    }
                }
            }
            catch { }
            return 0;
        }

        int ICoreWebView2WebMessageReceivedEventHandler.Invoke(ICoreWebView2 sender, ICoreWebView2WebMessageReceivedEventArgs args)
        {
            try
            {
                IntPtr jsonPtr;
                if (args.get_WebMessageAsJson(out jsonPtr) >= 0 && jsonPtr != IntPtr.Zero)
                {
                    string json = Marshal.PtrToStringUni(jsonPtr);
                    Marshal.FreeCoTaskMem(jsonPtr);
                    if (!string.IsNullOrEmpty(json)) HandleWebMessage(json);
                }
            }
            catch { }
            return 0;
        }

        private void HandleWebMessage(string json)
        {
            var mType = Regex.Match(json, "\"type\"\\s*:\\s*\"([^\"]+)\"");
            if (!mType.Success) return;
            string type = mType.Groups[1].Value;

            if (type == "studio:hotkey-get")
            {
                PostHotkeyStateToWeb();
            }
            else if (type == "studio:hotkey-pause")
            {
                _hotkeyPaused = true;
                ApplyGlobalHotkey();
            }
            else if (type == "studio:hotkey-resume")
            {
                _hotkeyPaused = false;
                ApplyGlobalHotkey();
                PostHotkeyStateToWeb();
            }
            else if (type == "studio:hotkey-reset")
            {
                _hotkeyPaused = false;
                _hotkeyConfig.Enabled = true;
                _hotkeyConfig.Modifiers = HotkeyConfig.DefaultModifiers;
                _hotkeyConfig.Vk = HotkeyConfig.DefaultVk;
                _hotkeyConfig.Display = HotkeyConfig.DefaultDisplay;
                _hotkeyConfig.Save();
                ApplyGlobalHotkey();
                PostHotkeyStateToWeb();
            }
            else if (type == "studio:hotkey-set")
            {
                _hotkeyPaused = false;

                var mEnabled = Regex.Match(json, "\"enabled\"\\s*:\\s*(true|false)", RegexOptions.IgnoreCase);
                if (mEnabled.Success)
                {
                    _hotkeyConfig.Enabled = string.Equals(mEnabled.Groups[1].Value, "true", StringComparison.OrdinalIgnoreCase);
                }

                var mMod = Regex.Match(json, "\"modifiers\"\\s*:\\s*(\\d+)");
                uint modVal;
                if (mMod.Success && uint.TryParse(mMod.Groups[1].Value, out modVal))
                {
                    _hotkeyConfig.Modifiers = modVal & 0x07u;
                }

                var mVk = Regex.Match(json, "\"vk\"\\s*:\\s*(\\d+)");
                uint vkVal;
                if (mVk.Success && uint.TryParse(mVk.Groups[1].Value, out vkVal) && vkVal > 0)
                {
                    _hotkeyConfig.Vk = vkVal;
                }

                var mDisp = Regex.Match(json, "\"display\"\\s*:\\s*\"((?:\\\\.|[^\"])*)\"");
                if (mDisp.Success)
                {
                    try
                    {
                        string d = Regex.Unescape(mDisp.Groups[1].Value);
                        if (!string.IsNullOrWhiteSpace(d)) _hotkeyConfig.Display = d;
                    }
                    catch { }
                }

                _hotkeyConfig.Save();
                ApplyGlobalHotkey();
                PostHotkeyStateToWeb();
            }
        }

        private void UpdateWebViewBounds()
        {
            if (_controller == null || IsDisposed) return;
            if (WindowState == FormWindowState.Minimized) return;

            Rectangle rc = ClientRectangle;
            if (rc.Width > 0 && rc.Height > 0)
            {
                _controller.put_Bounds(new RECT(0, 0, rc.Width, rc.Height));
            }
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            if (WindowState != FormWindowState.Minimized && Visible)
            {
                _lastVisibleState = WindowState;
                UpdateWebViewBounds();
            }
        }

        protected override void OnLocationChanged(EventArgs e)
        {
            base.OnLocationChanged(e);
            if (_controller != null && Visible) _controller.NotifyParentWindowPositionChanged();
        }

        protected override void OnActivated(EventArgs e)
        {
            base.OnActivated(e);
            if (Visible && _controller != null) _controller.MoveFocus(0);
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (!_forceExit &&
                e.CloseReason != CloseReason.WindowsShutDown &&
                e.CloseReason != CloseReason.ApplicationExitCall)
            {
                e.Cancel = true;
                HideToTray();
                return;
            }

            CleanupResources();
            base.OnFormClosing(e);
        }

        protected override void WndProc(ref Message m)
        {
            if (m.Msg == NativeMethods.WM_HOTKEY && m.WParam == (IntPtr)HOTKEY_ID)
            {
                ToggleWindowByHotkey();
                return;
            }
            if (_activateMsgId != 0 && (uint)m.Msg == _activateMsgId)
            {
                RestoreFromTray();
                return;
            }
            base.WndProc(ref m);
        }

        private void CleanupResources()
        {
            try
            {
                if (_hotkeyRegistered && IsHandleCreated)
                {
                    NativeMethods.UnregisterHotKey(Handle, HOTKEY_ID);
                    _hotkeyRegistered = false;
                }
            }
            catch { }

            try
            {
                if (_trayIcon != null)
                {
                    _trayIcon.Visible = false;
                    _trayIcon.Dispose();
                    _trayIcon = null;
                }
            }
            catch { }

            try
            {
                if (_trayIconImg != null)
                {
                    _trayIconImg.Dispose();
                    _trayIconImg = null;
                }
            }
            catch { }

            try
            {
                if (_trayMenu != null)
                {
                    _trayMenu.Dispose();
                    _trayMenu = null;
                }
            }
            catch { }

            try
            {
                if (_controller != null)
                {
                    _controller.Close();
                    Marshal.FinalReleaseComObject(_controller);
                    _controller = null;
                }
            }
            catch { }

            _webview = null;
            _environment = null;
        }
    }

    internal static class Program
    {
        private const string MutexName = @"Local\OpenEcomAI.Window";
        private const string ShowEventName = @"Local\OpenEcomAI.ShowEvent";
        private const string ActivateMessageName = "OpenEcomAI_Activate_Existing_Window";

        [MethodImpl(MethodImplOptions.NoInlining)]
        private static bool CheckWebView2Runtime()
        {
            try
            {
                IntPtr verPtr;
                int verHr = NativeMethods.GetAvailableCoreWebView2BrowserVersionString(null, out verPtr);
                if (verHr < 0 || verPtr == IntPtr.Zero)
                {
                    MessageBox.Show(
                        "Microsoft Edge WebView2 Runtime is not installed on this PC.\nPlease install Microsoft Edge or the WebView2 Runtime first.",
                        "OpenEcom AI Studio",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    return false;
                }
                Marshal.FreeCoTaskMem(verPtr);
                return true;
            }
            catch
            {
                MessageBox.Show(
                    "Unable to load WebView2Loader.dll.",
                    "OpenEcom AI Studio",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return false;
            }
        }

        [STAThread]
        private static void Main()
        {
            try { ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072 | SecurityProtocolType.Tls12; } catch { }
            uint activateMsgId = NativeMethods.RegisterWindowMessage(ActivateMessageName);

            bool createdNew;
            using (var mutex = new Mutex(true, MutexName, out createdNew))
            {
                if (!createdNew)
                {
                    NativeMethods.AllowSetForegroundWindow(NativeMethods.ASFW_ANY);
                    try
                    {
                        using (var showEvt = EventWaitHandle.OpenExisting(ShowEventName))
                        {
                            showEvt.Set();
                        }
                    }
                    catch { }
                    NativeMethods.PostMessage((IntPtr)NativeMethods.HWND_BROADCAST, activateMsgId, IntPtr.Zero, IntPtr.Zero);
                    return;
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);

                string runtimeDir;
                string appDir;

                if (EmbeddedBundle.HasEmbeddedApp())
                {
                    string extractErr;
                    if (!EmbeddedBundle.EnsureExtracted(out runtimeDir, out appDir, out extractErr))
                    {
                        MessageBox.Show(extractErr, "OpenEcom AI Studio", MessageBoxButtons.OK, MessageBoxIcon.Error);
                        return;
                    }
                }
                else
                {
                    runtimeDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
                    appDir = Path.Combine(runtimeDir, "app");
                }

                string loaderPath = Path.Combine(runtimeDir, "WebView2Loader.dll");
                string htmlPath = Path.Combine(appDir, "index.html");
                string iconPath = Path.Combine(appDir, "app.ico");

                if (!File.Exists(htmlPath))
                {
                    MessageBox.Show(
                        "Cannot find app/index.html.\nKeep the executable, WebView2Loader.dll, and the app folder together.",
                        "OpenEcom AI Studio",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    return;
                }

                if (!File.Exists(loaderPath))
                {
                    MessageBox.Show(
                        "Missing WebView2Loader.dll.",
                        "OpenEcom AI Studio",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    return;
                }

                NativeMethods.SetDllDirectory(runtimeDir);

                if (!CheckWebView2Runtime()) return;

                Icon appIcon = null;
                Icon trayIconImg = null;
                try
                {
                    if (File.Exists(iconPath))
                    {
                        appIcon = new Icon(iconPath);
                        trayIconImg = new Icon(iconPath, SystemInformation.SmallIconSize);
                    }
                    else
                    {
                        appIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                    }
                }
                catch { }

                string userDataFolder = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "OpenEcomAI",
                    "webview");

                string startUrl = new Uri(htmlPath).AbsoluteUri;

                using (var showEvent = new EventWaitHandle(false, EventResetMode.AutoReset, ShowEventName))
                using (var exitEvent = new ManualResetEvent(false))
                using (var form = new MainForm(startUrl, userDataFolder, appIcon, trayIconImg, activateMsgId))
                {
                    var watcher = new Thread(() =>
                    {
                        WaitHandle[] handles = { showEvent, exitEvent };
                        while (true)
                        {
                            int idx = WaitHandle.WaitAny(handles);
                            if (idx == 1) break;
                            try
                            {
                                if (!form.IsDisposed && form.IsHandleCreated)
                                {
                                    form.BeginInvoke((Action)(() => form.RestoreFromTray()));
                                }
                            }
                            catch { }
                        }
                    });
                    watcher.IsBackground = true;
                    watcher.Start();

                    Application.Run(form);
                    exitEvent.Set();
                }

                if (trayIconImg != null) trayIconImg.Dispose();
                if (appIcon != null) appIcon.Dispose();
                GC.KeepAlive(mutex);
            }
        }
    }
}
