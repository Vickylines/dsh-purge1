package offline.fixture.masks;
import android.app.Activity;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONArray;
import java.util.ArrayDeque;

public class Trial extends Activity {
    private static final String TAG = "MaskFixture";
    private final ArrayDeque<Runnable> plan = new ArrayDeque<>();
    private WebView web;
    private float scale;
    private int count;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setBlockNetworkLoads(true);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) {
                Log.i(TAG, "WEBVIEW " + WebView.getCurrentWebViewPackage().versionName);
                web.postDelayed(Trial.this::start, 600);
            }
        });
        setContentView(web);
        web.loadUrl("file:///android_asset/feedback.html");
    }
    void next() {
        if (plan.isEmpty()) { Log.i(TAG, "FINISHED " + count); return; }
        web.postDelayed(plan.removeFirst(), 180);
    }
    void evaluate(String script, android.webkit.ValueCallback<String> cb) {
        web.evaluateJavascript("(()=>{const e=k=>document.getElementById('shot-'+k), a=e('canvas');" + script + "})()", cb);
    }
    void check(String name, String test, String details) {
        plan.add(() -> poll(name, test, details, 80));
    }
    void poll(String name, String test, String details, int n) {
        evaluate("return [!!(" + test + ")," + details + "]", result -> {
            if (result.startsWith("[true,")) {
                Log.i(TAG, "PASS " + (++count) + " " + name + " " + result);
                next();
            } else if (n > 0) {
                web.postDelayed(() -> poll(name, test, details, n - 1), 125);
            } else {
                evaluate("return trace.slice(-14)", last -> Log.e(TAG, "FAIL " + name + " " + result + " " + last));
            }
        });
    }
    void point(int kind, long start, float x, float y) {
        MotionEvent.PointerProperties finger = new MotionEvent.PointerProperties();
        finger.id = 0;
        finger.toolType = MotionEvent.TOOL_TYPE_FINGER;
        MotionEvent.PointerCoords coords = new MotionEvent.PointerCoords();
        coords.x = x * scale;
        coords.y = y * scale;
        coords.pressure = kind == MotionEvent.ACTION_UP ? 0 : 1;
        coords.size = 0.09f;
        MotionEvent event = MotionEvent.obtain(start, SystemClock.uptimeMillis(), kind, 1,
                new MotionEvent.PointerProperties[]{finger}, new MotionEvent.PointerCoords[]{coords},
                0, 0, 1, 1, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0);
        web.dispatchTouchEvent(event);
        event.recycle();
    }
    void send(float x, float y, float dx, float dy) {
        final long start = SystemClock.uptimeMillis();
        point(MotionEvent.ACTION_DOWN, start, x, y);
        if (dx != 0 || dy != 0) for (int n = 1; n <= 8; n++) {
            final float d = n / 8f;
            web.postDelayed(() -> point(MotionEvent.ACTION_MOVE, start, x + dx * d, y + dy * d), n * 24);
        }
        web.postDelayed(() -> { point(MotionEvent.ACTION_UP, start, x + dx, y + dy); next(); }, dx == 0 && dy == 0 ? 70 : 230);
    }
    void target(String id, float x, float y, float dx, float dy) {
        plan.add(() -> evaluate("e('" + id + "').scrollIntoView({block:'center',inline:'nearest'})", value ->
            web.postVisualStateCallback(count, new WebView.VisualStateCallback() {
                @Override public void onComplete(long request) {
                    web.postOnAnimation(() -> place(id, x, y, dx, dy));
                }
            })
        ));
    }
    void place(String id, float x, float y, float dx, float dy) {
        evaluate("const r=e('" + id + "').getBoundingClientRect();return [r.x,r.y,r.width,r.height,innerWidth]", bounds -> {
            try {
                JSONArray rect = new JSONArray(bounds);
                final float w = (float) rect.getDouble(2), h = (float) rect.getDouble(3);
                scale = web.getWidth() / (float) rect.getDouble(4);
                send((float) rect.getDouble(0) + x * w, (float) rect.getDouble(1) + y * h, w * dx, h * dy);
            } catch (Exception error) { Log.e(TAG, "FAIL bounds " + id + " " + bounds); }
        });
    }
    void tap(String id) { target(id, .5f, .5f, 0, 0); }
    void run(String script) { plan.add(() -> evaluate(script, value -> next())); }
    void start() {
        String status = "e('status').textContent";
        String len = "e('list').options.length";
        String pos = "['x','y','w','h'].map(k=>e(k).valueAsNumber)";
        run("window.taps=0;window.trace=[];" +
            "for(const kind of ['pointerdown','pointerup','pointercancel','click']){" +
            "window.addEventListener(kind,ev=>{if(kind==='pointerdown'&&ev.pointerType==='touch')window.taps++;" +
            "window.trace.push([kind,ev.target.id,ev.pointerType,Math.round(ev.timeStamp)])},true)}");
        check("viewport", "e('launch').textContent.length>0", "[innerWidth,innerHeight,devicePixelRatio]");
        tap("launch");
        check("open", "a.width===1080&&document.documentElement.scrollWidth<=innerWidth", "[a.width,a.height]");
        tap("email");
        check("email", len + "===1", status);
        tap("find");
        check("found", "!e('all').hidden&&e('hits').children.length===1", status);
        tap("all");
        check("duplicate", len + "===2&&e('y').valueAsNumber===465", pos);
        tap("name");
        check("notebook", len + "===3", status);
        tap("undo");
        check("undo", len + "===2", pos);
        tap("redo");
        check("redo", len + "===3", pos);
        tap("finish");
        check("png", "!e('save').hidden&&e('count').textContent.includes('52,160')", "e('count').textContent");
        tap("back");
        target("canvas", .30f, .20f, .28f, .11f);
        check("draw", len + "===4&&Math.abs(e('x').value-324)<10&&Math.abs(e('w').value-302)<10", pos);
        target("canvas", .44f, .255f, .08f, .025f);
        check("move", len + "===4&&Math.abs(e('x').value-410)<10", pos);
        target("canvas", .38f, .225f, -.13f, -.04f);
        check("resize", len + "===4&&Math.abs(e('x').value-270)<10&&e('w').valueAsNumber>=430", pos);
        run("window.area=(52160+e('w').valueAsNumber*e('h').valueAsNumber).toLocaleString('en-US')");
        tap("finish");
        check("second", "!e('save').hidden&&taps===13&&e('count').textContent.includes(area)",
                "[taps,e('count').textContent]");
        tap("back");
        tap("undo");
        check("undo-resize", len + "===4&&Math.abs(e('x').value-410)<10", pos);
        tap("undo");
        check("undo-move", len + "===4&&Math.abs(e('x').value-324)<10", pos);
        tap("undo");
        check("undo-create", len + "===3", status);
        tap("close");
        check("close", "!document.getElementById('shot').open&&a.width===0&&e('crop').width===0", "[a.width,a.height]");
        tap("launch");
        check("restore", len + "===3&&a.width===1080&&taps===19", "[taps," + status + "]");
        next();
    }
}
