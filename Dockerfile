FROM gcr.io/distroless/cc-debian13:nonroot
ARG TARGETARCH
COPY dist/linux-${TARGETARCH}/drainboard /usr/local/bin/drainboard
COPY LICENSE THIRD-PARTY-NOTICES.md /licenses/
ENV DRAINBOARD_HOST=0.0.0.0 DRAINBOARD_DB=/home/nonroot/drainboard.db
VOLUME /home/nonroot
EXPOSE 7777
ENTRYPOINT ["/usr/local/bin/drainboard"]
