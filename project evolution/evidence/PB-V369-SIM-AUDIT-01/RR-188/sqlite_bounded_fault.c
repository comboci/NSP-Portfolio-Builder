/* Disposable test adapter. Only one write to the exact lab WAL can fail. */
#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/types.h>
static int one_fault(int fd){
 const char *wal=getenv("PB_TEST_EXACT_WAL"),*marker=getenv("PB_TEST_ONE_FAULT");
 char link[64],target[4096];
 if(!wal||!marker||!strstr(wal,"/data/rr188-")||!strstr(marker,"/data/rr188-")||
    !strstr(wal,"/database/Portfolio.db-wal"))return 0;
 snprintf(link,sizeof(link),"/proc/self/fd/%d",fd);
 ssize_t n=readlink(link,target,sizeof(target)-1); if(n<0)return 0;
 target[n]=0;if(strcmp(target,wal)||unlink(marker))return 0;
 const char msg[]="PB_RR188 one exact WAL pwrite returned ENOSPC\n";
 (void)write(2,msg,sizeof(msg)-1);errno=ENOSPC;return 1;
}
ssize_t pwrite(int fd,const void *buf,size_t n,off_t off){
 if(one_fault(fd))return -1;
 ssize_t (*real)(int,const void*,size_t,off_t)=dlsym(RTLD_NEXT,"pwrite");
 return real(fd,buf,n,off);
}
ssize_t pwrite64(int fd,const void *buf,size_t n,off64_t off){
 if(one_fault(fd))return -1;
 ssize_t (*real)(int,const void*,size_t,off64_t)=dlsym(RTLD_NEXT,"pwrite64");
 return real(fd,buf,n,off);
}
