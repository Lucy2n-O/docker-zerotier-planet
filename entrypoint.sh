#!/bin/sh
# ZeroTier 新建的 zt* 网卡统一设置 MTU，控制器下发的值会被此循环覆盖
MTU=1280

while true; do
    for path in /sys/class/net/zt*; do
        [ -e "$path" ] || continue
        ip link set dev "${path##*/}" mtu "$MTU" 2>/dev/null
    done
    sleep 5
done &

exec /usr/sbin/zerotier-one
