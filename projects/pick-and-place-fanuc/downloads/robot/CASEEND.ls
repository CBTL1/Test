/PROG  CASEEND
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "Case end handshake";
PROG_SIZE	= 0;
CREATE		= DATE 26-12-14  TIME 12:00:00;
MODIFIED	= DATE 26-12-14  TIME 12:00:00;
FILE_NAME	= ;
VERSION		= 0;
LINE_COUNT	= 0;
MEMORY_SIZE	= 0;
PROTECT		= READ_WRITE;
TCD:  STACK_SIZE	= 0,
      TASK_PRIORITY	= 50,
      TIME_SLICE	= 0,
      BUSY_LAMP_OFF	= 0,
      ABORT_REQUEST	= 0,
      PAUSE_REQUEST	= 0;
DEFAULT_GROUP	= *,*,*,*,*;
CONTROL_CODE	= 00000000 00000000;
/APPL
/MN
   1:  ! Case end ;
   2:  ! Version 0.1.0 ;
   3:  ! M-10iD/12, R-30iB Plus ;
   4:  ! Result: 1 completed, 2 failed, 3 ;
   5:  ! alternative sequence required, 4 ;
   6:  ! unknown case, 5 bad parameter. ;
   7:  GO[2:Result]=R[3:Result] ;
   8:  DO[2:Case busy]=OFF ;
   9:  DO[3:Case done]=ON ;
  10:  WAIT DI[2:Done ack]=ON ;
  11:  DO[3:Case done]=OFF ;
  12:  GO[1:Case echo]=0 ;
  13:  GO[2:Result]=0 ;
  14:  WAIT DI[2:Done ack]=OFF ;
/POS
/END
