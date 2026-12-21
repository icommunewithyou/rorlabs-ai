package ai.rorlabs.app;

import android.content.Context;

import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/**
 * 마음·관계 SNS — the daily run (WorkManager, unique periodic work "ror-usage", and one-off runs after the page asks):
 * SNS screen time into rorlabs/sns/screentime and, every 30 days, the blog feed into rorlabs/sns/blog (UsageJob).
 * It always ends as a success: whatever could not run now (no access, no folder, offline) is tried on the next day.
 */
public class UsageWorker extends Worker {

    public UsageWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        UsageJob.runAll(getApplicationContext());
        return Result.success();
    }
}
