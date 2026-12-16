/* Lab only: one exact WAL frame-header barrier, never activate outside rr189 clone. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
static void barrier(int fd,size_t n,long long off,ssize_t result){
 if(n!=24||off<32||result!=24)return;
 const char *wal=getenv("PB_TEST_EXACT_WAL"),*marker=getenv("PB_TEST_WAL_PAUSE");
 if(!wal||!marker||!strstr(wal,"/data/rr189-")||!strstr(marker,"/data/rr189-"))return;
 char link[64],dest[4096];snprintf(link,sizeof(link),"/proc/self/fd/%d",fd);
 ssize_t l=readlink(link,dest,sizeof(dest)-1);if(l<0)return;dest[l]=0;
 if(strcmp(wal,dest)||unlink(marker))return;
 char msg[128];int len=snprintf(msg,sizeof(msg),"PB_RR189 paused after WAL frame header at offset %lld, before its data bytes\n",off);
 if(len>0&&(size_t)len<sizeof(msg))(void)write(2,msg,(size_t)len);
 raise(SIGSTOP);
}
ssize_t pwrite(int fd,const void *buf,size_t n,off_t off){
 ssize_t (*real)(int,const void*,size_t,off_t)=dlsym(RTLD_NEXT,"pwrite");
 ssize_t written=real(fd,buf,n,off);barrier(fd,n,(long long)off,written);return written;
}
ssize_t pwrite64(int fd,const void *buf,size_t n,off64_t off){
 ssize_t (*real)(int,const void*,size_t,off64_t)=dlsym(RTLD_NEXT,"pwrite64");
 ssize_t written=real(fd,buf,n,off);barrier(fd,n,(long long)off,written);return written;
}
