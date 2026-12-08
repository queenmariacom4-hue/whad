import path from "node:path";
import express, { type ErrorRequestHandler, type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

const jsonBodyErrorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (
    error instanceof SyntaxError
    && "status" in error
    && error.status === 400
    && "body" in error
  ) {
    res.status(400).json({ error: "Request body contains invalid JSON." });
    return;
  }
  next(error);
};

app.use(jsonBodyErrorHandler);


const publicDir = path.resolve(__dirname, "../../flood-rescue/dist/public");
app.use(express.static(publicDir));
app.use((req, res, next) => {
  if (req.method === "GET" && !req.path.startsWith("/api")) {
    res.sendFile(`${publicDir}/index.html`);
    return;
  }
  next();
});

export default app;
