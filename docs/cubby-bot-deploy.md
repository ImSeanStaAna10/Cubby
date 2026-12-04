# Deploy Cubby Bot and Smart Add

FastAPI runs as a separate Render Free web service. It calls Cloudflare Workers AI over HTTPS to run `@cf/google/gemma-4-26b-a4b-it` for text and images. Stay on Cloudflare's Workers Free plan to stop inference requests when the daily allowance is exhausted. [FastAPI on Render](https://render.com/docs/deploy-fastapi) · [Cloudflare pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Gemma model](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/)

## Cloudflare and Render setup

1. In Cloudflare, open **Workers AI → Use REST API**. Copy the account ID and use **Create a Workers AI API Token**, scoped to the intended account. Save the token directly in the FastAPI service's environment. [Cloudflare REST setup](https://developers.cloudflare.com/workers-ai/get-started/rest-api/)
2. Create a **Python 3 Web Service** on Render from the Cubby repository. Select **Free**, set branch `main`, root directory `ai-service`, and health check `/health`. Use `pip install -r requirements.txt` to build and `uvicorn main:app --host 0.0.0.0 --port $PORT` to start. Enable **After CI Checks Pass** for releases from `main`.
3. Set `SMART_ADD_PROVIDER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and a new `SMART_ADD_TOKEN` of at least 32 URL-safe characters in the FastAPI service. Set the same `SMART_ADD_TOKEN` on the existing Express service. Runbooks and commits should only contain placeholders.

## Release checks

1. Check that `/health` returns `200` and an unauthenticated `POST /plan` returns `401`. With the service token, send a synthetic Taglish command, a pasted link, and a synthetic WebP screenshot. Verify structured drafts and extracted text. Record the first response after idle and a second response while warm.
2. On the Express service set `SMART_ADD_ORIGIN` to the FastAPI HTTPS origin and `SMART_ADD_TIMEOUT_MS=100000`. Verify authenticated requests to both AI routes. Express resolves matches by owner and delegates confirmed changes to the existing entry APIs.
3. Set `VITE_SMART_ADD_PROVIDER=cloudflare` and `VITE_SMART_ADD_ENABLED=true` on the frontend, then rebuild. Check the provider disclosure, draft confirmation, and manual fallback. Disable the feature flag and rebuild if the hosted model fails validation.

The frontend and Express allow for the Free service to wake after idle. Render's two web services share 750 active instance hours per workspace per month. Use a Render workspace without a payment method and keep Cloudflare on Workers Free for a $0 deployment. Render can charge for bandwidth or build overages if a payment method is on file. Cloudflare receives only the submitted text and optional normalized image. The integration uses synchronous inference with `store: false` and keeps the provider token in FastAPI. [Render Free limits](https://render.com/docs/free) · [Cloudflare data handling](https://developers.cloudflare.com/workers-ai/platform/data-usage/)
