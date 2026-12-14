FROM alpine:3.24 AS builder

WORKDIR /app
COPY ZeroTierOne /app/ZeroTierOne

# 仅构建客户端：不启用控制器(ZT_NONFREE)与 SSO(避免 cargo/rust)
RUN set -x \
    && sed -i 's|dl-cdn.alpinelinux.org|mirrors.ustc.edu.cn|g' /etc/apk/repositories \
    && apk update \
    && apk add --no-cache build-base linux-headers \
    && cd ZeroTierOne \
    && make -j$(nproc) ZT_SSO_SUPPORTED=0 \
    && echo "build success!"

FROM alpine:3.24

ENV TZ=Asia/Shanghai

COPY --from=builder /app/ZeroTierOne/zerotier-one /usr/sbin/zerotier-one
COPY entrypoint.sh /entrypoint.sh

RUN set -x \
    && sed -i 's|dl-cdn.alpinelinux.org|mirrors.ustc.edu.cn|g' /etc/apk/repositories \
    && apk update \
    && apk add --no-cache libstdc++ tzdata iproute2 \
    && chmod +x /entrypoint.sh \
    && ln -s zerotier-one /usr/sbin/zerotier-cli \
    && ln -s zerotier-one /usr/sbin/zerotier-idtool

VOLUME [ "/var/lib/zerotier-one" ]

ENTRYPOINT [ "/entrypoint.sh" ]
