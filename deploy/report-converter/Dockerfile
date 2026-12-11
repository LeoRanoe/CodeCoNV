# Rapportsjablonen v1.2 §3 / §10: the report converter (LibreOffice through Gotenberg, open source, self-hosted).
# Licensed CODECO fonts (gadugi.ttf, gadugib.ttf) are mounted read-only at /usr/local/share/fonts/codeco at run time and
# never baked into the image; without them fontconfig falls back to Segoe UI, Arial, then Liberation Sans.
FROM gotenberg/gotenberg:8
USER root
COPY fonts.conf /etc/fonts/conf.d/60-codeco-report.conf
RUN mkdir -p /usr/local/share/fonts/codeco && fc-cache -f
USER gotenberg
# Only the LibreOffice route is used; Chromium routes stay off. Bind to localhost or a private network only, and put an
# authenticating proxy in front when it is not on the same host (REPORT_CONVERTER_TOKEN).
CMD ["gotenberg", "--api-timeout=120s", "--chromium-auto-start=false"]
