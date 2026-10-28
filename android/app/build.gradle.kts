// The app: the game in a WebView, served by the app's own relay (Relay.java). The game comes from build/game, where
// tools/build-apk.js stages it (the page, css/ and js/, with the font inlined) before it runs Gradle: build it with that.
import java.util.Properties

plugins {
    id("com.android.application")
}

val game = rootProject.projectDir.parentFile
// the version beside the title: versionName, and versionCode from it (0.48.0 -> 4800)
val ver = Regex("""id="verBtn"[^>]*>v(\d+)\.(\d+)\.(\d+)<""").find(File(game, "Crater Derby.html").readText())?.groupValues
    ?: error("No version label in Crater Derby.html")
// the release key, named with its passwords in keystore.properties (not in git: see docs/android.md)
val keys = Properties().apply { rootProject.file("keystore.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) } }

android {
    namespace = "com.craterderby.app"
    compileSdk = 36
    buildToolsVersion = "36.1.0" // (the one installed here: the plugin would download its own default otherwise)

    defaultConfig {
        applicationId = "com.craterderby.app"
        minSdk = 26
        targetSdk = 36
        versionName = "${ver[1]}.${ver[2]}.${ver[3]}"
        versionCode = ver[1].toInt() * 10000 + ver[2].toInt() * 100 + ver[3].toInt()
    }

    signingConfigs {
        if (keys.getProperty("storeFile") != null) create("release") {
            storeFile = rootProject.file(keys.getProperty("storeFile")) // (from android/)
            storePassword = keys.getProperty("storePassword")
            keyAlias = keys.getProperty("keyAlias")
            keyPassword = keys.getProperty("keyPassword")
        }
    }
    buildTypes {
        // both signed with the release key when there is one, so either installs over the other
        debug { signingConfigs.findByName("release")?.let { signingConfig = it } }
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("game").get().asFile)
}
