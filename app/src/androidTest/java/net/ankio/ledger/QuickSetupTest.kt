package net.ankio.ledger

import android.app.UiAutomation
import android.content.Context
import android.os.Build
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import net.ankio.ledger.capture.CaptureRuntime
import net.ankio.ledger.capture.ChannelSettings
import net.ankio.ledger.capture.ScreenCaptureService
import net.ankio.ledger.capture.captureServiceComponent
import net.ankio.ledger.core.PaymentApps
import net.ankio.ledger.ui.MainActivity
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith

/** Exercise real service grants separately from optional OEM advice. No payment fixtures needed. */
@RunWith(AndroidJUnit4::class)
class QuickSetupTest {
    private fun waitFor(check:()->Boolean) {
        val deadline=SystemClock.elapsedRealtime()+10_000
        while(!check() && SystemClock.elapsedRealtime()<deadline)SystemClock.sleep(50)
        assertTrue(check())
    }
    private fun exercise(block:(LedgerApp,ActivityScenario<MainActivity>,WebUiProbe,(Boolean)->Unit)->Unit) {
        assumeTrue(Build.MODEL.contains("sdk_gphone") || Build.FINGERPRINT.startsWith("generic"))
        val app=ApplicationProvider.getApplicationContext<LedgerApp>()
        val automation=InstrumentationRegistry.getInstrumentation().getUiAutomation(UiAutomation.FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES)
        val resolver=app.contentResolver
        val services=Settings.Secure.getString(resolver,"enabled_accessibility_services")
        val accessibility=Settings.Secure.getInt(resolver,"accessibility_enabled",0)
        val component=captureServiceComponent(app).flattenToString()
        val shake=app.channels.enabled(ChannelSettings.Channel.OCR)
        val automatic=app.channels.automaticEnabled()
        val selected=app.channels.selectedAutoPackages()
        val prefs=app.getSharedPreferences("background_setup",Context.MODE_PRIVATE)
        val previous=prefs.all.toMap()
        val exempt=app.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(app.packageName)
        fun battery(value:Boolean) {
            automation.executeShellCommand("cmd deviceidle whitelist ${if(value)"+" else "-"}${app.packageName}")
                .use { java.io.FileInputStream(it.fileDescriptor).readBytes() }
            waitFor { app.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(app.packageName)==value }
        }
        fun permission(value:Boolean) {
            val other=services.orEmpty().split(':').filter { it.isNotBlank() && it!=component }
            val current=if(value)other+component else other
            Settings.Secure.putString(resolver,"enabled_accessibility_services",current.joinToString(":"))
            Settings.Secure.putInt(resolver,"accessibility_enabled",if(current.isEmpty())0 else 1)
            waitFor { app.channels.permitted(ChannelSettings.Channel.OCR)==value && (ScreenCaptureService.current!=null)==value }
        }
        automation.adoptShellPermissionIdentity(android.Manifest.permission.WRITE_SECURE_SETTINGS)
        try {
            app.channels.set(ChannelSettings.Channel.OCR,false)
            app.channels.setAutomaticEnabled(false)
            PaymentApps.entries.forEach { app.channels.setAutoPackage(it.packageName,false) }
            CaptureRuntime.stopSafely()
            permission(false);battery(false);prefs.edit().clear().commit()
            ActivityScenario.launch(MainActivity::class.java).use { scenario ->
                val web=WebUiProbe(scenario);web.ready();web.run("go('settings')")
                block(app,scenario,web,::permission)
            }
        } finally {
            app.channels.set(ChannelSettings.Channel.OCR,false);app.channels.setAutomaticEnabled(false)
            CaptureRuntime.stopSafely()
            battery(exempt)
            Settings.Secure.putString(resolver,"enabled_accessibility_services",services)
            Settings.Secure.putInt(resolver,"accessibility_enabled",accessibility)
            val edit=prefs.edit().clear();previous.forEach { (key,value)->if(value is Boolean)edit.putBoolean(key,value) };edit.commit()
            PaymentApps.entries.forEach { app.channels.setAutoPackage(it.packageName,it.packageName in selected) }
            app.channels.setAutomaticEnabled(automatic);app.channels.set(ChannelSettings.Channel.OCR,shake)
            automation.dropShellPermissionIdentity();app.changed()
        }
    }
    private fun assertBackgroundUnconfirmed(app:LedgerApp) {
        val prefs=app.getSharedPreferences("background_setup",Context.MODE_PRIVATE)
        listOf("battery","autostart","task_lock","battery_skipped","autostart_skipped","task_lock_skipped","completed").forEach {
            assertFalse("Quick start must not manufacture a grant, confirmation or skip: $it",prefs.getBoolean(it,false))
        }
    }

    @Test fun existingGrantEnablesShakeImmediatelyWithoutRepeatingItOnRecreation()=exercise { app,scenario,web,permission ->
        permission(true)
        web.run("document.querySelector('[data-channel=ocr]').click()")
        web.await("document.querySelector('#setup-title')?.textContent==='摇一摇识别已开启'")
        assertTrue(app.channels.enabled(ChannelSettings.Channel.OCR))
        assertBackgroundUnconfirmed(app)
        val generation=app.channels.generation(ChannelSettings.Channel.OCR)
        scenario.recreate();web.ready()
        web.await("document.querySelector('#setup-title')?.textContent==='摇一摇识别已开启'")
        assertEquals("A restored completion screen must not enable the channel again",generation,app.channels.generation(ChannelSettings.Channel.OCR))
        assertBackgroundUnconfirmed(app)
    }

    @Test fun grantingAfterRecreationCompletesOnlyTheChosenPaymentApplication()=exercise { app,scenario,web,permission ->
        scenario.onActivity { it.permissionSetup.startAutomatic(PaymentApps.WECHAT);it.permissionSetup.action("check") }
        web.await("document.querySelector('#setupMessage')?.textContent.includes('请开启')")
        assertFalse(app.channels.captureEnabled())
        scenario.recreate();web.ready()
        web.await("document.querySelector('#setup-title')?.textContent==='开启页面识别'")
        permission(true)
        // onServiceConnected publishes a revision; no extra confirmation or activity resume is needed.
        web.await("document.querySelector('#setup-title')?.textContent==='微信自动记账已开启'")
        assertEquals(setOf(PaymentApps.WECHAT),app.channels.selectedAutoPackages())
        assertTrue(app.channels.automaticEnabled())
        assertFalse(app.channels.enabled(ChannelSettings.Channel.OCR))
        assertBackgroundUnconfirmed(app)
    }

    @Test fun deferringSetupDoesNotEnableAnythingWhenPermissionArrivesLater()=exercise { app,scenario,web,permission ->
        scenario.onActivity { it.permissionSetup.startAutomatic(PaymentApps.ALIPAY) }
        web.await("document.querySelector('#setup-check')?.textContent==='稍后设置，先记账'")
        web.run("document.querySelector('#setup-check').click()")
        web.await("!document.querySelector('#detailDialog').open")
        scenario.recreate();web.ready()
        permission(true)
        scenario.onActivity { it.permissionSetup.resume() }
        assertFalse(app.channels.captureEnabled())
        assertTrue(app.channels.selectedAutoPackages().isEmpty())
        assertBackgroundUnconfirmed(app)
        web.await("!document.querySelector('#detailDialog').open")
    }

    @Test fun optionalInspectionAfterActivationCannotReactivateASwitchedOffFeature()=exercise { app,scenario,web,permission ->
        permission(true)
        scenario.onActivity { it.permissionSetup.startAutomatic(PaymentApps.ALIPAY) }
        web.await("document.querySelector('#setup-title')?.textContent==='支付宝自动记账已开启'")
        web.run("document.querySelector('[data-setup-action=\"view:battery\"]').click()")
        web.await("Boolean(document.querySelector('[data-setup-step=battery]'))")
        app.channels.setAutomaticEnabled(false)
        scenario.recreate();web.ready()
        web.await("Boolean(document.querySelector('[data-setup-step=battery]'))")
        scenario.onActivity {
            repeat(3) { _ -> it.permissionSetup.action("skip") }
            it.permissionSetup.action("check")
        }
        web.await("document.querySelector('#setup-title')?.textContent==='运行设置已检查'")
        assertFalse(app.channels.captureEnabled())
        assertEquals(setOf(PaymentApps.ALIPAY),app.channels.selectedAutoPackages())
    }
}
