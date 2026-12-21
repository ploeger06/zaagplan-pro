package nl.zaagplanpro.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.graphics.Color;
import android.os.Build;
import android.view.WindowInsets;
import android.net.Uri;
import android.print.PrintManager;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final String ORIGIN="https://appassets.androidplatform.net/assets/";
    private static final int EXPORT=501;
    private WebView web;
    private byte[] pending;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(16,45,56));
        getWindow().setNavigationBarColor(Color.rgb(16,45,56));
        web=new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setSupportMultipleWindows(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return !r.getUrl().toString().startsWith(ORIGIN);}
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
                String u=r.getUrl().toString();
                if(!u.startsWith(ORIGIN))return empty();
                String file=r.getUrl().getLastPathSegment();
                if(file==null||!file.matches("[a-zA-Z0-9._-]+"))return empty();
                try {
                    InputStream in=getAssets().open(file);
                    String type=file.endsWith(".html")?"text/html":file.endsWith(".js")?"application/javascript":file.endsWith(".css")?"text/css":file.endsWith(".png")?"image/png":file.endsWith(".webmanifest")?"application/manifest+json":"application/octet-stream";
                    return new WebResourceResponse(type,type.startsWith("image/")?null:"UTF-8",in);
                }catch(Exception e){return empty();}
            }
        });
        web.addJavascriptInterface(new Bridge(),"AndroidZaag");
        setContentView(web);
        if(Build.VERSION.SDK_INT>=35)web.setOnApplyWindowInsetsListener((view,insets)->{
            android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars());
            view.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;
        });
        web.loadUrl(ORIGIN+"index.html?app=android");
    }
    private WebResourceResponse empty(){return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));}
    private final class Bridge {
        @JavascriptInterface public void saveFile(String name,String mime,String data){
            if(name==null||!name.matches("[^/\\\\]+\\.(pdf|jpg|csv|xlsx)")||data==null||data.length()>55_000_000)return;
            if(!("application/pdf".equals(mime)||"image/jpeg".equals(mime)||"text/csv;charset=utf-8".equals(mime)||"text/csv".equals(mime)||"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet".equals(mime)))return;
            try {
                byte[] bytes=Base64.decode(data,Base64.DEFAULT);
                runOnUiThread(()->{
                    if(pending!=null){Toast.makeText(MainActivity.this,"Rond de vorige download eerst af.",Toast.LENGTH_SHORT).show();return;}
                    pending=bytes;
                    Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType(mime.split(";")[0]);
                    i.putExtra(Intent.EXTRA_TITLE,name);
                    try{startActivityForResult(i,EXPORT);}catch(Exception e){pending=null;Toast.makeText(MainActivity.this,"Bestand opslaan lukt niet.",Toast.LENGTH_LONG).show();}
                });
            }catch(Exception ignored){}
        }
        @JavascriptInterface public void copyText(String value){
            runOnUiThread(()->{ClipboardManager c=(ClipboardManager)getSystemService(Context.CLIPBOARD_SERVICE);c.setPrimaryClip(ClipData.newPlainText("Zaagplan",value));});
        }
        @JavascriptInterface public void printPage(){
            runOnUiThread(()->{PrintManager mgr=(PrintManager)getSystemService(Context.PRINT_SERVICE);mgr.print("Zaagplan Pro",web.createPrintDocumentAdapter("Zaagplan Pro"),null);});
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request!=EXPORT)return;
        byte[] bytes=pending;pending=null;
        if(result!=RESULT_OK||data==null||data.getData()==null||bytes==null)return;
        try(OutputStream out=getContentResolver().openOutputStream(data.getData())){if(out==null)throw new Exception();out.write(bytes);Toast.makeText(this,"Bestand opgeslagen.",Toast.LENGTH_SHORT).show();}
        catch(Exception e){Toast.makeText(this,"Opslaan mislukt.",Toast.LENGTH_LONG).show();}
    }
}
