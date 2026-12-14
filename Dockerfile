FROM alpine:3.24 as builder

ENV TZ=Asia/Shanghai

WORKDIR /app
ADD ./patch/entrypoint.sh /app/entrypoint.sh
ADD ./patch/mkworld_custom.cpp /app/patch/mkworld_custom.cpp
COPY ZeroTierOne /app/ZeroTierOne

# init tool
RUN set -x\
    && sed -i 's|dl-cdn.alpinelinux.org|mirrors.ustc.edu.cn|g' /etc/apk/repositories\
    && apk update\
    && apk add --no-cache git python3 npm make g++ linux-headers curl pkgconfig openssl-dev jq build-base gcc cmake go \
    && echo "env prepare success!"

# make zerotier-one
RUN set -x\
    && curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y\
    && source "$HOME/.cargo/env"\
    && cd ZeroTierOne\
    && make ZT_SYMLINK=1 ZT_NONFREE=1 \
    && make -j ZT_NONFREE=1 \
    && make install\
    && echo "make success!"\
    && zerotier-one -d || true\
    && sleep 5s\
    && (ps -ef |grep zerotier-one |grep -v grep |awk '{print $1}' |xargs kill -9 || true)\
    && echo "zerotier-one init success!"\
    && cd /app/ZeroTierOne \
    && cp /app/patch/mkworld_custom.cpp mkworld.cpp \
    && c++ -std=c++17 -pthread -I. -Iext -o mkworld node/ECC.cpp node/Salsa20.cpp node/SHA512.cpp node/Identity.cpp node/Utils.cpp node/InetAddress.cpp osdep/OSUtils.cpp mkworld.cpp -lm \
    && mkdir -p /var/lib/zerotier-one \
    && mv mkworld /var/lib/zerotier-one\
    && echo "mkworld build success!"



#make ztncui 
COPY ztncui /app/ztncui
RUN set -x \
    && cd /app/ztncui/src \
    && npm config set registry https://registry.npmmirror.com\
    && npm install -g node-gyp\
    && npm install 

FROM alpine:3.24

WORKDIR /app

ENV IP_ADDR4=''
ENV IP_ADDR6=''

ENV ZT_PORT=24748
ENV API_PORT=28443

ENV GH_MIRROR="https://mirror.ghproxy.com/"
ENV TZ=Asia/Shanghai

COPY --from=builder /app/ztncui /bak/ztncui
COPY --from=builder /var/lib/zerotier-one /bak/zerotier-one

COPY --from=builder /app/ZeroTierOne/zerotier-one /usr/sbin/zerotier-one
COPY --from=builder /app/entrypoint.sh /app/entrypoint.sh

RUN set -x \
    && sed -i 's|dl-cdn.alpinelinux.org|mirrors.ustc.edu.cn|g' /etc/apk/repositories \
    && apk update \
    && apk add --no-cache npm curl jq openssl\
    && mkdir /app/config -p 


VOLUME [ "/app/dist","/app/ztncui","/var/lib/zerotier-one","/app/config"]

CMD ["/bin/sh","/app/entrypoint.sh"]
