import { z } from "zod";
import { defineJob, type JobMap } from "./jobs/define.ts";

/** Platform tasks. `platform.ping` proves the path enqueue_public/enqueue_staff → worker (S1.1). */
export const jobs: JobMap = {
  "platform.ping": defineJob(z.strictObject({}), (_payload, context) => {
    context.logger.info("platform.ping.done", { attempt: context.attempt });
    return Promise.resolve();
  }),
};
