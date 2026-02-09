# AssetForge AI - Developer Documentation

**AssetForge AI** is a professional-grade tool designed for game developers to analyze, crop, and pack game assets. It features a hybrid architecture supporting both **Online AI (Gemini)** for high-level understanding and **Offline (TensorFlow.js)** for privacy-focused, zero-latency processing.

## 🚀 Core Features

### 1. Asset Extractor (Smart Cut)
*   **Hybrid Intelligence:**
    *   **Online Mode (Gemini 3 Flash):** Uses Multimodal AI to detect complex objects, sprites, and characters even in noisy backgrounds.
    *   **Offline Mode (TensorFlow.js):** Uses COCO-SSD and computer vision algorithms (Projection Scanning) to detect distinct shapes without internet.
*   **Smart Background Removal:** 
    *   **Auto-Detect:** Automatically samples the background color from the image corners.
    *   **Interactive Picker:** Tap anywhere on the image to sample and remove specific colors.
    *   **Edge Smoothing:** Includes anti-aliasing and "Hole Filling" to prevent artifacts in transparent sprites.

### 2. Spritesheet Packer
*   **Batch Processing:** Combine multiple isolated sprites into a single texture atlas.
*   **Animation Preview:** built-in player to test sprite animations with adjustable FPS.
*   **Auto Layout:** Intelligent grid calculation to minimize wasted space.
*   **Export:** Generates standard PNG spritesheets ready for Unity, Godot, or web engines.

---

## 📱 Android Porting Guide (WebView)

To run this application as a native Android APK using **Android Code Studio** or standard **Android Studio**:

### 1. Build the Web Application
Open the terminal in the project root and run:
```bash
npm install
npm run build
```
This generates a `dist/` folder containing the compiled HTML/CSS/JS.

### 2. Android Project Structure
Copy the contents of the `dist/` folder into your Android project's assets directory:
```text
app/
├── src/
│   ├── main/
│   │   ├── assets/           <-- PASTE 'dist' CONTENTS HERE (index.html, etc.)
│   │   ├── java/com/app/
│   │   │   └── MainActivity.kt
│   │   └── AndroidManifest.xml
```

### 3. Essential Permissions
Add these to `AndroidManifest.xml` to allow AI processing and file uploads:
```xml
<manifest ...>
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    
    <application android:hardwareAccelerated="true" ... >
        ...
    </application>
</manifest>
```

### 4. WebView Logic (MainActivity.kt)
You must override `WebChromeClient` to enable the file picker (`<input type="file">`).

```kotlin
package com.example.assetforge

import android.webkit.*
import android.net.Uri
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import android.os.Bundle

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null

    // Native File Picker Handler
    private val fileChooser = registerForActivityResult(ActivityResultContracts.GetMultipleContents()) { uris ->
        fileUploadCallback?.onReceiveValue(uris.toTypedArray())
        fileUploadCallback = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            // Important for performance
            cacheMode = WebSettings.LOAD_DEFAULT 
        }

        webView.webChromeClient = object : WebChromeClient() {
            // Triggered when user clicks <input type="file">
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileUploadCallback = filePathCallback
                fileChooser.launch("image/*")
                return true
            }
        }

        // Load the local React app
        webView.loadUrl("file:///android_asset/index.html")
    }

    override fun onBackPressed() {
        if (webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }
}
```

---

## 🛠 Tech Stack
*   **Framework:** React 19
*   **Styling:** TailwindCSS
*   **AI Integration:** Google GenAI SDK (`@google/genai`)
*   **Computer Vision:** TensorFlow.js (`@tensorflow/tfjs`, `@tensorflow-models/coco-ssd`)
*   **3D Engine:** Three.js (Experimental Voxel Features)
