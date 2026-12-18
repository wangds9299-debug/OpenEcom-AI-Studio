/* OpenEcom AI Studio configuration.
   Keep real keys out of Git. Configure your keys via Preferences > API Settings
   inside the app (stored in browser localStorage), or edit this file locally. */
window.APP_CFG = {
  PASSWORD: "",                              // Optional access password; leave empty to disable lock screen
  GRSAI_BASE: "https://grsaiapi.com",        // Global: https://grsaiapi.com | China: https://grsai.dakka.com.cn
  GRSAI_KEY: "",                             // Required for AI Image, Wan/HappyWan Video, Cutout, Outpaint, Inpaint & LLM
  API_KEY: "",                               // Optional: Kling Omni video via SCAPI
  SCAPI_BASE: "https://api.scapi.net",
  IMGBB_KEY: "",                             // Optional: ImgBB API key for hosting local reference images
  OSS_UPLOAD: "",                            // Optional: Custom multipart upload endpoint (POST "file" -> {"url":"..."})
  REMOTE_CFG_URL: "",                        // Optional: Remote announcement/update JSON endpoint
  TOOL_VERSION: "1.0.0"
};
// Merge user keys saved via Preferences > API Settings (browser localStorage)
(function(){
  try {
    var s = JSON.parse(localStorage.getItem('studio_api_settings') || '{}') || {};
    Object.keys(s).forEach(function(k){ if(s[k]) window.APP_CFG[k] = s[k]; });
  } catch(e){}
})();
