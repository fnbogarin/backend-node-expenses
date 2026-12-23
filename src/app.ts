import express from "express";

import { expenseApiRouter } from "./expenses/expense.api";

export const createApp = (): express.Express => {
  const app = express();

  app.use(express.json());

  app.use((_req, res, next) => {
    res.header("Access-Control-Allow-Origin", "*");
    res.header("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
    res.header("Access-Control-Allow-Headers", "Content-Type,Accept");
    next();
  });

  app.options("/v1/*", (_req, res) => {
    res.sendStatus(204);
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/v1", expenseApiRouter);

  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      console.error(error);
      res.status(500).json({ error: "Internal server error" });
    },
  );

  return app;
};
