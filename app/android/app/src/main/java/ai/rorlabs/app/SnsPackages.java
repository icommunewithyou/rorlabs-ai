package ai.rorlabs.app;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * The SNS apps whose screen time the app counts (UsageWorker). The same nine as the web (ror-mind.js SNS_PACKAGES, which adds
 * them up per day); a node test checks the two lists match. Only these package names are compared against usage events:
 * the app never lists or looks up installed apps (no QUERY_ALL_PACKAGES).
 */
public final class SnsPackages {

    public static final List<String> ALL = Collections.unmodifiableList(Arrays.asList(
        "com.kakao.talk",
        "com.facebook.katana",
        "com.instagram.android",
        "com.instagram.barcelona",
        "com.whatsapp",
        "com.google.android.youtube",
        "com.zhiliaoapp.musically",
        "com.ss.android.ugc.trill",
        "com.nhn.android.blog"
    ));

    private SnsPackages() {}

    public static boolean has(String pkg) {
        return pkg != null && ALL.contains(pkg);
    }
}
