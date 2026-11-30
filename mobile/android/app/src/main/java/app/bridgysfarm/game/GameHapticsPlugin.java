package app.bridgysfarm.game;

import android.app.Activity;
import android.os.Build;
import android.view.HapticFeedbackConstants;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "GameHaptics")
public class GameHapticsPlugin extends Plugin {
    @PluginMethod
    public void play(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            call.resolve();
            return;
        }
        String type = call.getString("type", "success");
        activity.runOnUiThread(() -> {
            WebView web = getBridge().getWebView();
            if (activity.isFinishing() || activity.isDestroyed() || web == null || !web.isShown() || !web.hasWindowFocus()) {
                call.resolve();
                return;
            }
            int effect = HapticFeedbackConstants.VIRTUAL_KEY;
            if ("light".equals(type)) effect = HapticFeedbackConstants.CLOCK_TICK;
            else if ("celebrate".equals(type)) effect = HapticFeedbackConstants.LONG_PRESS;
            else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) effect = HapticFeedbackConstants.CONFIRM;
            // No ignore-setting flags: Android applies the user's touch-feedback setting and device support.
            try {
                web.performHapticFeedback(effect);
                call.resolve();
            } catch (RuntimeException error) {
                call.reject("Vibration unavailable", error);
            }
        });
    }
}
