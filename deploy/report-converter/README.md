# Report converter

`docker build -t codeco-report-converter deploy/report-converter`

`docker run -d -p 127.0.0.1:3410:3000 -v <licensed fonts>:/usr/local/share/fonts/codeco:ro codeco-report-converter`

Set `REPORT_CONVERTER_URL` (and `REPORT_CONVERTER_TOKEN` behind a proxy) for the app. Gadugi is a Microsoft font: install it
only where the licence allows (decision CODECO, register O-8). Without it the reports use Segoe UI, Arial or Liberation Sans;
`scripts/report-v12-check.py` lists the embedded font of every generated PDF.
