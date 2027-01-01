package com.example

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : ComponentActivity() {

    private var webView: WebView? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())

        val wv = WebView(this).apply {
            keepScreenOn = true
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor("#1A1410"))
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            overScrollMode = View.OVER_SCROLL_NEVER

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = false
                allowFileAccess = true
                allowContentAccess = false
                allowFileAccessFromFileURLs = false
                allowUniversalAccessFromFileURLs = false
                builtInZoomControls = false
                displayZoomControls = false
                setSupportZoom(false)
                useWideViewPort = true
                loadWithOverviewMode = true
                mediaPlaybackRequiresUserGesture = false
                cacheMode = WebSettings.LOAD_DEFAULT
            }

            addJavascriptInterface(NusantaraBridge(this@MainActivity), "AndroidBridge")

            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    pushSafeInsets(view)
                }
            }
        }

        ViewCompat.setOnApplyWindowInsetsListener(wv) { v, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.systemBars()
            )
            val density = resources.displayMetrics.density
            val top = (bars.top / density).toInt()
            val bottom = (bars.bottom / density).toInt()
            val left = (bars.left / density).toInt()
            val right = (bars.right / density).toInt()
            v.post {
                (v as? WebView)?.evaluateJavascript(
                    "window.__applySafeInsets && window.__applySafeInsets($top,$right,$bottom,$left);",
                    null
                )
            }
            insets
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val activeWeb = webView
                if (activeWeb != null) {
                    activeWeb.evaluateJavascript(
                        "(function(){return window.__handleBack ? window.__handleBack() : false;})()"
                    ) { result ->
                        if (result != "true") {
                            finish()
                        }
                    }
                } else {
                    finish()
                }
            }
        })

        setContentView(wv)
        webView = wv
        wv.loadUrl("file:///android_asset/web/index.html")
    }

    private fun pushSafeInsets(view: WebView?) {
        if (view == null) return
        val insets = ViewCompat.getRootWindowInsets(view) ?: return
        val bars = insets.getInsets(
            WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.systemBars()
        )
        val density = resources.displayMetrics.density
        val top = (bars.top / density).toInt()
        val bottom = (bars.bottom / density).toInt()
        val left = (bars.left / density).toInt()
        val right = (bars.right / density).toInt()
        view.evaluateJavascript(
            "window.__applySafeInsets && window.__applySafeInsets($top,$right,$bottom,$left);",
            null
        )
    }

    override fun onResume() {
        super.onResume()
        webView?.onResume()
        webView?.resumeTimers()
    }

    override fun onPause() {
        webView?.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        webView?.destroy()
        webView = null
        super.onDestroy()
    }
}

private class NusantaraBridge(private val context: Context) {
    @JavascriptInterface
    fun vibrate(ms: Long) {
        val clamped = ms.coerceIn(5L, 120L)
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val mgr = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                mgr?.defaultVibrator?.vibrate(
                    VibrationEffect.createOneShot(clamped, VibrationEffect.DEFAULT_AMPLITUDE)
                )
            } else {
                @Suppress("DEPRECATION")
                val v = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v?.vibrate(
                        VibrationEffect.createOneShot(clamped, VibrationEffect.DEFAULT_AMPLITUDE)
                    )
                } else {
                    @Suppress("DEPRECATION")
                    v?.vibrate(clamped)
                }
            }
        } catch (_: Exception) {
            // Safe ignore on devices without vibrator
        }
    }
}
