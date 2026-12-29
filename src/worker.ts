import { handle } from "@astrojs/cloudflare/handler";

import { withRequestDatabase } from "./app/database";
import { syncDependencies } from "./app/jobs";
import { syncDueConnections } from "./sync";

export default {
  fetch: handle,

  async scheduled(_controller, _env, context) {
    context.waitUntil(
      withRequestDatabase(async () => {
        const syncs = await syncDueConnections(syncDependencies);
        const failed = syncs.filter(({ result }) => !result.ok).length;
        console.log(`Scheduled run: ${syncs.length} syncs, ${failed} failed`);
      }),
    );
  },
} satisfies ExportedHandler<Env>;
