# This source archive contains no prebuilt application. The default target builds
# for this Mac and opens the result. "make install" only builds and installs.
export PATH := /usr/bin:/bin:/usr/sbin:/sbin
.PHONY: start install
start: install
	@/usr/bin/open "$$HOME/Applications/牛马日记.app" --args --show

install:
	@./install-source.sh
